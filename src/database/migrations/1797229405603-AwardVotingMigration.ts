import { MigrationInterface, QueryRunner, Table } from "typeorm";

export class AwardVotingMigration1797229405603 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({ name: "award_categories", columns: [
      { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
      { name: "uuid", type: "varchar", length: "36", isUnique: true },
      { name: "title", type: "varchar", length: "255" }, { name: "description", type: "text" },
      { name: "createdBy", type: "varchar", isNullable: true }, { name: "deletedAt", type: "datetime", isNullable: true },
      { name: "createdAt", type: "timestamp", default: "CURRENT_TIMESTAMP" },
      { name: "updatedAt", type: "timestamp", default: "CURRENT_TIMESTAMP", onUpdate: "CURRENT_TIMESTAMP" },
    ] }));
    await queryRunner.createTable(new Table({ name: "award_nominees", columns: [
      { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
      { name: "uuid", type: "varchar", length: "36", isUnique: true }, { name: "category_uuid", type: "varchar", length: "36" },
      { name: "title", type: "varchar", length: "255" }, { name: "description", type: "text", isNullable: true },
      { name: "cover_image", type: "varchar", length: "2048" }, { name: "deletedAt", type: "datetime", isNullable: true },
      { name: "createdAt", type: "timestamp", default: "CURRENT_TIMESTAMP" },
      { name: "updatedAt", type: "timestamp", default: "CURRENT_TIMESTAMP", onUpdate: "CURRENT_TIMESTAMP" },
    ], foreignKeys: [{ columnNames: ["category_uuid"], referencedTableName: "award_categories", referencedColumnNames: ["uuid"], onDelete: "CASCADE" }] }));
    await queryRunner.createTable(new Table({ name: "award_nominee_players", columns: [
      { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
      { name: "nominee_uuid", type: "varchar", length: "36" }, { name: "player_uuid", type: "varchar", length: "36" },
    ], uniques: [{ name: "UQ_award_nominee_player", columnNames: ["nominee_uuid", "player_uuid"] }], foreignKeys: [
      { columnNames: ["nominee_uuid"], referencedTableName: "award_nominees", referencedColumnNames: ["uuid"], onDelete: "CASCADE" },
      { columnNames: ["player_uuid"], referencedTableName: "players", referencedColumnNames: ["uuid"], onDelete: "CASCADE" },
    ] }));
    await queryRunner.createTable(new Table({ name: "award_votes", columns: [
      { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
      { name: "category_uuid", type: "varchar", length: "36" }, { name: "nominee_uuid", type: "varchar", length: "36" },
      { name: "voter_uuid", type: "varchar", length: "36" }, { name: "createdAt", type: "timestamp", default: "CURRENT_TIMESTAMP" },
    ], uniques: [{ name: "UQ_award_vote_category_voter", columnNames: ["category_uuid", "voter_uuid"] }], foreignKeys: [
      { columnNames: ["category_uuid"], referencedTableName: "award_categories", referencedColumnNames: ["uuid"], onDelete: "CASCADE" },
      { columnNames: ["nominee_uuid"], referencedTableName: "award_nominees", referencedColumnNames: ["uuid"], onDelete: "CASCADE" },
      { columnNames: ["voter_uuid"], referencedTableName: "players", referencedColumnNames: ["uuid"], onDelete: "CASCADE" },
    ] }));
  }
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("award_votes");
    await queryRunner.dropTable("award_nominee_players");
    await queryRunner.dropTable("award_nominees");
    await queryRunner.dropTable("award_categories");
  }
}
