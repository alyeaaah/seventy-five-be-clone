import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany } from "typeorm";
import { AwardCategory } from "./AwardCategory";

@Entity("award_seasons")
export class AwardSeason {
  @PrimaryGeneratedColumn() id: number | undefined;
  @Column("uuid", { unique: true, generated: "uuid", default: "uuid_generate_v4()" }) uuid: string = "uuid_generate_v4()";
  @Column({ type: "varchar", length: 255 }) title: string = "";
  @Column({ type: "varchar", length: 2048 }) cover_image: string = "";
  @Column({ type: "datetime" }) voting_start_at: Date = new Date();
  @Column({ type: "datetime" }) voting_end_at: Date = new Date();
  @Column({ type: "datetime" }) award_date: Date = new Date();
  @Column({ type: "boolean", default: false }) published: boolean = false;
  @Column({ type: "datetime", nullable: true }) deletedAt: Date | null = null;
  @CreateDateColumn({ type: "timestamp" }) createdAt: Date = new Date();
  @UpdateDateColumn({ type: "timestamp" }) updatedAt: Date = new Date();
  @OneToMany(() => AwardCategory, category => category.season) categories: AwardCategory[] | undefined;
}
