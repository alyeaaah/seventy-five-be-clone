import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, OneToMany, JoinColumn } from "typeorm";
import { AwardCategory } from "./AwardCategory";
import { AwardNomineePlayer } from "./AwardNomineePlayer";
import { AwardVote } from "./AwardVote";

@Entity("award_nominees")
export class AwardNominee {
  @PrimaryGeneratedColumn() id: number | undefined;
  @Column("uuid", { unique: true, generated: "uuid", default: "uuid_generate_v4()" }) uuid: string = "uuid_generate_v4()";
  @Column({ type: "varchar" }) category_uuid: string = "";
  @Column({ type: "varchar", length: 255 }) title: string = "";
  @Column({ type: "text", nullable: true }) description: string | null = null;
  @Column({ type: "varchar", length: 2048 }) cover_image: string = "";
  @Column({ type: "boolean", default: true }) enabled: boolean = true;
  @Column({ type: "boolean", default: false }) stepped_down: boolean = false;
  @Column({ type: "datetime", nullable: true }) deletedAt: Date | null = null;
  @CreateDateColumn({ type: "timestamp" }) createdAt: Date = new Date();
  @UpdateDateColumn({ type: "timestamp" }) updatedAt: Date = new Date();
  @ManyToOne(() => AwardCategory, category => category.nominees, { onDelete: "CASCADE" })
  @JoinColumn({ name: "category_uuid", referencedColumnName: "uuid" }) category: AwardCategory | undefined;
  @OneToMany(() => AwardNomineePlayer, nomineePlayer => nomineePlayer.nominee, { cascade: true }) players: AwardNomineePlayer[] | undefined;
  @OneToMany(() => AwardVote, vote => vote.nominee) votes: AwardVote[] | undefined;
}
