import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AwardNomineeEnabledMigration1797230100000 implements MigrationInterface {
  name = "AwardNomineeEnabledMigration1797230100000";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn("award_nominees", new TableColumn({ name: "enabled", type: "boolean", default: true }));
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("award_nominees", "enabled");
  }
}
