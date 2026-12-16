import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class PlayerViolenceNoteMigration1797450690300 implements MigrationInterface {
  name = "PlayerViolenceNoteMigration1797450690300";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn("players", new TableColumn({ name: "violence_note", type: "text", isNullable: true }));
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("players", "violence_note");
  }
}
