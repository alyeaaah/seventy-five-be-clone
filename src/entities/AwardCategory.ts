import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany } from "typeorm";
import { AwardNominee } from "./AwardNominee";
import { AwardVote } from "./AwardVote";
import { AwardSeason } from "./AwardSeason";
import { ManyToOne, JoinColumn } from "typeorm";

@Entity("award_categories")
export class AwardCategory {
  @PrimaryGeneratedColumn() id: number | undefined;
  @Column("uuid", { unique: true, generated: "uuid", default: "uuid_generate_v4()" }) uuid: string = "uuid_generate_v4()";
  @Column({ type: "varchar", length: 255 }) title: string = "";
  @Column({ type: "text" }) description: string = "";
  @Column({ type: "varchar", length: 36, nullable: true }) season_uuid: string | null = null;
  @Column({ type: "varchar", nullable: true }) createdBy: string | undefined;
  @Column({ type: "datetime", nullable: true }) deletedAt: Date | null = null;
  @CreateDateColumn({ type: "timestamp" }) createdAt: Date = new Date();
  @UpdateDateColumn({ type: "timestamp" }) updatedAt: Date = new Date();
  @OneToMany(() => AwardNominee, nominee => nominee.category) nominees: AwardNominee[] | undefined;
  @OneToMany(() => AwardVote, vote => vote.category) votes: AwardVote[] | undefined;
  @ManyToOne(() => AwardSeason, season => season.categories, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "season_uuid", referencedColumnName: "uuid" }) season: AwardSeason | undefined;
}
