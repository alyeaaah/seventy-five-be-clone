import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AwardSeasonPublishedMigration1797230000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn("award_seasons", new TableColumn({ name: "published", type: "boolean", default: false }));
  }
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("award_seasons", "published");
  }
}
