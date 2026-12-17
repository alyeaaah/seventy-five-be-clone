import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AwardVoteInvalidMigration1797483044000 implements MigrationInterface {
  name = "AwardVoteInvalidMigration1797483044000";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn("award_votes", new TableColumn({ name: "invalid", type: "boolean", default: false }));
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("award_votes", "invalid");
  }
}
