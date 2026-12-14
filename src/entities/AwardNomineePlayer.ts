import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Unique } from "typeorm";
import { AwardNominee } from "./AwardNominee";
import { Player } from "./Player";

@Entity("award_nominee_players")
@Unique("UQ_award_nominee_player", ["nominee_uuid", "player_uuid"])
export class AwardNomineePlayer {
  @PrimaryGeneratedColumn() id: number | undefined;
  @Column({ type: "varchar" }) nominee_uuid: string = "";
  @Column({ type: "varchar" }) player_uuid: string = "";
  @ManyToOne(() => AwardNominee, nominee => nominee.players, { onDelete: "CASCADE" })
  @JoinColumn({ name: "nominee_uuid", referencedColumnName: "uuid" }) nominee: AwardNominee | undefined;
  @ManyToOne(() => Player, { onDelete: "CASCADE" })
  @JoinColumn({ name: "player_uuid", referencedColumnName: "uuid" }) player: Player | undefined;
}
