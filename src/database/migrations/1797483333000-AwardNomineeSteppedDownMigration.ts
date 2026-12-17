import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AwardNomineeSteppedDownMigration1797483333000 implements MigrationInterface {
  name = "AwardNomineeSteppedDownMigration1797483333000";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn("award_nominees", new TableColumn({ name: "stepped_down", type: "boolean", default: false }));
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("award_nominees", "stepped_down");
  }
}
