import { Request, Response } from "express";
import { User } from "../entities/User";
import { AppDataSource } from "../data-source";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import config from "../config";
import Util from "../lib/util.lib";
import { Player } from "../entities/Player";
import { IsNull, Not } from "typeorm";
import { v4 as uuidv4 } from "uuid";
import nodemailer from "nodemailer";
import { randomInt } from "crypto";
import { EmailVerification } from "../entities/EmailVerification";

export default class AuthController {
  async requestPlayerLoginCode(req: Request, res: Response) {
    try {
      const email = String(req.body?.email || "").trim().toLowerCase();
      if (!email) return res.status(400).json({ message: "Email is required" });
      const playerRepo = AppDataSource.getRepository(Player);
      const player = await playerRepo.createQueryBuilder("player")
        .where("LOWER(player.email) = :email", { email })
        .andWhere("player.deletedAt IS NULL")
        .getOne();
      // Use the same response for unknown accounts to avoid revealing registered emails.
      if (!player || player.role === "ADMIN") return res.json({ message: "If the player account exists, a login code has been sent." });
      if (player.violence_note) return res.status(403).json({ code: "PLAYER_VIOLATION", message: "You have been violating our rules. Contact our team if you feel you have not violated our rules." });

      const verificationRepo = AppDataSource.getRepository(EmailVerification);
      await verificationRepo.update({ playerId: player.id!, isUsed: false }, { isUsed: true });
      let code = "";
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = String(randomInt(0, 1_000_000)).padStart(6, "0");
        if (!await verificationRepo.findOneBy({ code: candidate })) { code = candidate; break; }
      }
      if (!code) throw new Error("Unable to create a login code. Please try again.");
      const verification = verificationRepo.create({ playerId: player.id!, code, expiresAt: new Date(Date.now() + 10 * 60 * 1000), isUsed: false, verifiedAt: null });
      await verificationRepo.save(verification);

      // Use the same SMTP transport and sender as forgotPassword.
      const smtpConfig = {
        host: config.smtp.host,
        port: config.smtp.port,
        from: config.smtp.from,
        family: 4,
        secure: config.smtp.secure || false, // true for 465, false for other ports
        logger: true,
        debug: true,
        auth: {
          user: config.smtp.user,
          pass: config.smtp.pass,
        },
      };
      const transporter = nodemailer.createTransport(smtpConfig);
      const mailOptions = {
        from: config.smtp.from,
        to: player.email,
        subject: "Your Seventy Five sign-in code",
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#17202a"><h2>Sign in to Seventy Five</h2><p>Hi ${player.name},</p><p>Use this one-time code to sign in:</p><div style="font-size:32px;font-weight:700;letter-spacing:10px;padding:18px 22px;background:#f1f5f9;border-radius:8px;display:inline-block">${code}</div><p>This code expires in 10 minutes and can only be used once.</p><p>If you didn’t request this code, you can ignore this email.</p></div>`,
      };
      await transporter.sendMail(mailOptions);
      return res.json({ message: `If the player account exists (${player.email}), a login code has been sent.` });
    } catch (error: any) {
      Util.getInstance().loggingError(req, error.message);
      return res.status(400).json({ message: error.message });
    }
  }

  async verifyPlayerLoginCode(req: Request, res: Response) {
    try {
      const email = String(req.body?.email || "").trim().toLowerCase();
      const code = String(req.body?.code || "").trim();
      if (!email || !/^\d{6}$/.test(code)) return res.status(400).json({ message: "A valid email and six-digit code are required" });
      const player = await AppDataSource.getRepository(Player).createQueryBuilder("player")
        .where("LOWER(player.email) = :email", { email })
        .andWhere("player.deletedAt IS NULL")
        .getOne();
      if (!player || player.role === "ADMIN") return res.status(400).json({ message: "Email or login code is incorrect" });
      if (player.violence_note) return res.status(403).json({ code: "PLAYER_VIOLATION", message: "You have been violating our rules. Contact our team if you feel you have not violated our rules." });
      const verificationRepo = AppDataSource.getRepository(EmailVerification);
      const verification = await verificationRepo.findOneBy({ playerId: player.id!, code, isUsed: false });
      if (!verification || verification.expiresAt <= new Date()) return res.status(400).json({ message: "Email or login code is incorrect, or the code has expired" });

      // Conditional update ensures a code cannot be consumed by concurrent requests.
      const consumed = await verificationRepo.update({ id: verification.id, isUsed: false }, { isUsed: true, verifiedAt: new Date() });
      if (!consumed.affected) return res.status(400).json({ message: "This login code has already been used" });
      const payload = { id: player.id, uuid: player.uuid, username: player.username, role: player.role, name: player.name };
      const token = jwt.sign(payload, config.jwtSecret, { expiresIn: "1d" });
      Util.getInstance().loggingRes(req, { message: "Player signed in with email code", playerUuid: player.uuid });
      return res.json({ token });
    } catch (error: any) {
      Util.getInstance().loggingError(req, error.message);
      return res.status(400).json({ message: error.message });
    }
  }

  async login(req: Request, res: Response) {
    const { username, password } = req.body;
    try {
      if (!username || !password)
        throw new Error("Username and password needed!");
      const userRepository = AppDataSource.getRepository(User);
      const playerRepo = AppDataSource.getRepository(Player);

      const userPlayer = await playerRepo.findOne({
        where: [{
          email: username, 
          deletedAt: IsNull()
        }, {
          username: username, 
          deletedAt: IsNull()
        }, {
          phoneNumber: username, 
          deletedAt: IsNull()
        }],
      }); 
      const userAdmin = await userRepository.findOne({
        where: { username },
      });
      let role;
      let dbPasswd;
      if (!!userPlayer) {
        role = userPlayer.role;
        dbPasswd = userPlayer.password;
      } else if (!!userAdmin) {
        role = userAdmin.role;
        dbPasswd = userAdmin.password;
      } else {
        return res.status(400).json({ message: "Player is not found, please register!" });
      }
      const user = userPlayer || userAdmin;
      
      if (!user) throw new Error("Player is not found, please register!");
      const isMatch = await bcrypt.compare(password, (dbPasswd || ""));
      if (!isMatch) throw new Error("Username or password is incorrect!");
      if (userPlayer?.violence_note) return res.status(403).json({ code: "PLAYER_VIOLATION", message: "You have been violating our rules. Contact our team if you feel you have not violated our rules." });

      const payload = {
        id: user.id,
        uuid: user.uuid,
        username: user.username,
        role: role,
        name: user.name,
      };
      
      const token = await new Promise((resolve, reject) => {
        jwt.sign(
          payload,
          config.jwtSecret,
          { expiresIn: '1d' },
          (error, token) => {
            if (error) reject(error);
            resolve(token);
          }
        );
      });
      Util.getInstance().loggingRes(req, { token });
      return res.json({ token });
    } catch (error: any) {
      Util.getInstance().loggingError(req, error.message);
      return res.status(400).json({ message: error.message });
    }
  }

  async forgotPassword(req: Request, res: Response) {
    const { email } = req.body;
    try {
      if (!email)
        throw new Error("Email is required!");

      const userRepository = AppDataSource.getRepository(User);
      const playerRepo = AppDataSource.getRepository(Player);

      // Find user by email (check both User and Player tables)
      const userPlayer = await playerRepo.findOne({
        where: { email: email, deletedAt: IsNull() },
      });
      const userAdmin = await userRepository.findOne({
        where: { username: email }, // Admin users use username as email field
      });

      const user = userPlayer || userAdmin;
      
      if (!user) {
        // Don't reveal if email exists or not for security
        return res.json({ message: "If an account with that email exists, a password reset link has been sent." });
      }

      // Generate reset token
      const resetToken = uuidv4();
      const resetTokenExpiry = new Date(Date.now() + (3600000 * 6)); // 1 hour from now

      // Store reset token in database (we'll need to add these fields to entities)
      if (userPlayer) {
        userPlayer.resetToken = resetToken;
        userPlayer.resetTokenExpiry = resetTokenExpiry;
        await playerRepo.save(userPlayer);
      } else if (userAdmin) {
        userAdmin.resetToken = resetToken;
        userAdmin.resetTokenExpiry = resetTokenExpiry;
        await userRepository.save(userAdmin);
      }
      const smtpConfig = {
        host: config.smtp.host,
        port: config.smtp.port,
        from: config.smtp.from,
        family: 4, // force IPv4
        secure: config.smtp.secure || false, // true for 465, false for other ports
        logger: true,
        debug: true,
        auth: {
          user: config.smtp.user,
          pass: config.smtp.pass,
        },
      }
      
      // Send reset email
      const transporter = nodemailer.createTransport(smtpConfig);

      const resetUrl = `${process.env.FRONTEND_URL || 'https://seventyfive.club'}/reset-password?token=${resetToken}`;
      
      const mailOptions = {
        from: config.smtp.from,
        to: email,
        subject: "Password Reset - Seventy Five Club",
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333;">Password Reset Request</h2>
            <p>Hello ${user.name},</p>
            <p>You requested a password reset for your Seventy Five Club account.</p>
            <p>Click the link below to reset your password:</p>
            <a href="${resetUrl}" style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block; margin: 20px 0;">
              Reset Password
            </a>
            <p>Or copy and paste this link in your browser:</p>
            <p>${resetUrl}</p>
            <p>This link will expire in 1 hour for security reasons.</p>
            <p>If you didn't request this password reset, you can safely ignore this email.</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
            <p style="color: #666; font-size: 14px;">Seventy Five Club Tennis Management</p>
          </div>
        `,
      };

      await transporter.sendMail(mailOptions);
      
      Util.getInstance().loggingRes(req, { message: "Password reset email sent" });
      return res.json({ message: "If an account with that email exists, a password reset link has been sent." });
    } catch (error: any) {
      Util.getInstance().loggingError(req, error.message);
      return res.status(400).json({ message: error.message });
    }
  }

  async resetPassword(req: Request, res: Response) {
    const { token, newPassword } = req.body;
    try {
      if (!token || !newPassword)
        throw new Error("Token and new password are required!");

      const userRepository = AppDataSource.getRepository(User);
      const playerRepo = AppDataSource.getRepository(Player);

      // Find user by reset token
      const userPlayer = await playerRepo.findOne({
        where: { 
          resetToken: token, 
          resetTokenExpiry: Not(IsNull()), 
          deletedAt: IsNull() 
        },
      });
      const userAdmin = await userRepository.findOne({
        where: { 
          resetToken: token, 
          resetTokenExpiry: Not(IsNull())
        },
      });

      const user = userPlayer || userAdmin;
      
      if (!user) {
        throw new Error("Invalid or expired reset token");
      }

      // Check if token has expired
      if (user.resetTokenExpiry && user.resetTokenExpiry < new Date()) {
        throw new Error("Reset token has expired");
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(newPassword, 10);

      // Update password and clear reset token
      if (userPlayer) {
        userPlayer.password = hashedPassword;
        userPlayer.resetToken = undefined;
        userPlayer.resetTokenExpiry = undefined;
        await playerRepo.save(userPlayer);
      } else if (userAdmin) {
        userAdmin.password = hashedPassword;
        userAdmin.resetToken = undefined;
        userAdmin.resetTokenExpiry = undefined;
        await userRepository.save(userAdmin);
      }

      Util.getInstance().loggingRes(req, { message: "Password reset successful" });
      return res.json({ message: "Password has been reset successfully" });
    } catch (error: any) {
      Util.getInstance().loggingError(req, error.message);
      return res.status(400).json({ message: error.message });
    }
  }
}
