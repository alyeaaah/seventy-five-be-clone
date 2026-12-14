import { MigrationInterface, QueryRunner, Table, TableColumn, TableForeignKey } from "typeorm";

export class AwardSeasonMigration1797229800000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({ name: "award_seasons", columns: [
      { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
      { name: "uuid", type: "varchar", length: "36", isUnique: true },
      { name: "title", type: "varchar", length: "255" }, { name: "cover_image", type: "varchar", length: "2048" },
      { name: "voting_start_at", type: "datetime" }, { name: "voting_end_at", type: "datetime" }, { name: "award_date", type: "datetime" },
      { name: "deletedAt", type: "datetime", isNullable: true },
      { name: "createdAt", type: "timestamp", default: "CURRENT_TIMESTAMP" },
      { name: "updatedAt", type: "timestamp", default: "CURRENT_TIMESTAMP", onUpdate: "CURRENT_TIMESTAMP" },
    ] }));
    await queryRunner.addColumn("award_categories", new TableColumn({ name: "season_uuid", type: "varchar", length: "36", isNullable: true }));
    await queryRunner.createForeignKey("award_categories", new TableForeignKey({
      name: "FK_award_categories_season", columnNames: ["season_uuid"], referencedTableName: "award_seasons", referencedColumnNames: ["uuid"], onDelete: "SET NULL",
    }));
  }
  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("award_categories");
    const foreignKey = table?.foreignKeys.find(key => key.name === "FK_award_categories_season");
    if (foreignKey) await queryRunner.dropForeignKey("award_categories", foreignKey);
    await queryRunner.dropColumn("award_categories", "season_uuid");
    await queryRunner.dropTable("award_seasons");
  }
}
