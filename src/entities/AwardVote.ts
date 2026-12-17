import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Unique } from "typeorm";
import { AwardCategory } from "./AwardCategory";
import { AwardNominee } from "./AwardNominee";
import { Player } from "./Player";

@Entity("award_votes")
@Unique("UQ_award_vote_category_voter", ["category_uuid", "voter_uuid"])
export class AwardVote {
  @PrimaryGeneratedColumn() id: number | undefined;
  @Column({ type: "varchar" }) category_uuid: string = "";
  @Column({ type: "varchar" }) nominee_uuid: string = "";
  @Column({ type: "varchar" }) voter_uuid: string = "";
  @Column({ type: "boolean", default: false }) invalid: boolean = false;
  @CreateDateColumn({ type: "timestamp" }) createdAt: Date = new Date();
  @ManyToOne(() => AwardCategory, category => category.votes, { onDelete: "CASCADE" })
  @JoinColumn({ name: "category_uuid", referencedColumnName: "uuid" }) category: AwardCategory | undefined;
  @ManyToOne(() => AwardNominee, nominee => nominee.votes, { onDelete: "CASCADE" })
  @JoinColumn({ name: "nominee_uuid", referencedColumnName: "uuid" }) nominee: AwardNominee | undefined;
  @ManyToOne(() => Player, { onDelete: "CASCADE" })
  @JoinColumn({ name: "voter_uuid", referencedColumnName: "uuid" }) voter: Player | undefined;
}
