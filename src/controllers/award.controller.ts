import { AppDataSource } from "../data-source";
import { AwardCategory } from "../entities/AwardCategory";
import { AwardNominee } from "../entities/AwardNominee";
import { AwardNomineePlayer } from "../entities/AwardNomineePlayer";
import { AwardVote } from "../entities/AwardVote";
import { Player } from "../entities/Player";
import { AwardSeason } from "../entities/AwardSeason";
import { In, IsNull } from "typeorm";
import { v4 as uuidv4 } from "uuid";

// Only expose the player fields needed to display a nominee. Keep the UUID for
// the admin nominee editor, which uses it to retain selected players.
const safeNominee = (nominee: AwardNominee) => ({
  ...nominee,
  players: nominee.players?.map(link => ({
    player: link.player && {
      uuid: link.player.uuid,
      name: link.player.name,
      media_url: link.player.media_url,
      avatar_url: link.player.avatar_url,
    },
  })),
});

export default class AwardController {
  async listCategories(req: any, res: any) {
    try {
      const categories = await AppDataSource.getRepository(AwardCategory).find({
        where: { deletedAt: IsNull() }, relations: { nominees: { players: { player: true } } }, order: { createdAt: "ASC" }
      });
      const data = await Promise.all(categories.map(async category => ({
        ...category,
        nominees: await Promise.all((category.nominees || []).filter(n => !n.deletedAt).map(async nominee => ({
          ...safeNominee(nominee),
          voteCount: await AppDataSource.getRepository(AwardVote).countBy({ nominee_uuid: nominee.uuid, invalid: false }),
        })))
      })));
      return res.json({ data });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async listSeasons(req: any, res: any) {
    try {
      const seasons = await AppDataSource.getRepository(AwardSeason).find({
        where: { deletedAt: IsNull() }, relations: { categories: { nominees: { players: { player: true } } } }, order: { award_date: "DESC" },
      });
      const data = seasons.map(season => ({ ...season, categories: season.categories?.map(category => ({
        ...category, nominees: category.nominees?.map(safeNominee),
      })) }));
      return res.json({ data });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async upcomingPublishedSeasons(req: any, res: any) {
    try {
      const now = new Date();
      const data = await AppDataSource.getRepository(AwardSeason).createQueryBuilder("season")
        .leftJoinAndSelect("season.categories", "category", "category.deletedAt IS NULL")
        .leftJoinAndSelect("category.nominees", "nominee", "nominee.deletedAt IS NULL")
        .leftJoinAndSelect("nominee.players", "nomineePlayer")
        .leftJoinAndSelect("nomineePlayer.player", "player")
        .where("season.deletedAt IS NULL")
        .andWhere("season.published = :published", { published: true })
        .andWhere("season.award_date >= :now", { now })
        .orderBy("season.award_date", "ASC")
        .addOrderBy("category.createdAt", "ASC")
        .getMany();
      return res.json({ data: data.map(season => ({ ...season, categories: season.categories?.map(category => ({
        ...category, nominees: category.nominees?.map(safeNominee),
      })) })) });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async mySeasonVotes(req: any, res: any) {
    try {
      const voterUuid = req.data?.uuid;
      if (!voterUuid) return res.status(401).json({ message: "Authenticated player is required" });
      const votes = await AppDataSource.getRepository(AwardVote).createQueryBuilder("vote")
        .innerJoin("vote.category", "category")
        .where("category.season_uuid = :seasonUuid", { seasonUuid: req.params.seasonUuid })
        .andWhere("vote.voter_uuid = :voterUuid", { voterUuid })
        .select(["vote.category_uuid", "vote.nominee_uuid"])
        .getMany();
      return res.json({ data: votes });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async createSeason(req: any, res: any) {
    try {
      const { title, cover_image, voting_start_at, voting_end_at, award_date, published } = req.body;
      if (![title, cover_image, voting_start_at, voting_end_at, award_date].every(value => typeof value === "string" && value.trim()))
        return res.status(400).json({ message: "Title, cover image, voting start, voting end, and award date are required" });
      const start = new Date(voting_start_at), end = new Date(voting_end_at), award = new Date(award_date);
      if ([start, end, award].some(date => Number.isNaN(date.getTime()))) return res.status(400).json({ message: "Season dates must be valid" });
      if (start >= end) return res.status(400).json({ message: "Voting end must be after voting start" });
      const repo = AppDataSource.getRepository(AwardSeason);
      if (published !== undefined && typeof published !== "boolean") return res.status(400).json({ message: "Published must be true or false" });
      const data = await repo.save(repo.create({ uuid: uuidv4(), title: title.trim(), cover_image: cover_image.trim(), voting_start_at: start, voting_end_at: end, award_date: award, published: published ?? false }));
      return res.status(201).json({ data });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async updateSeason(req: any, res: any) {
    try {
      const repo = AppDataSource.getRepository(AwardSeason);
      const season = await repo.findOneBy({ uuid: req.params.seasonUuid, deletedAt: IsNull() });
      if (!season) return res.status(404).json({ message: "Award season not found" });
      const { title, cover_image, voting_start_at, voting_end_at, award_date, published } = req.body;
      if (title !== undefined) { if (typeof title !== "string" || !title.trim()) return res.status(400).json({ message: "Title is required" }); season.title = title.trim(); }
      if (cover_image !== undefined) { if (typeof cover_image !== "string" || !cover_image.trim()) return res.status(400).json({ message: "Cover image is required" }); season.cover_image = cover_image.trim(); }
      if (published !== undefined) { if (typeof published !== "boolean") return res.status(400).json({ message: "Published must be true or false" }); season.published = published; }
      for (const [field, value] of [["voting_start_at", voting_start_at], ["voting_end_at", voting_end_at], ["award_date", award_date]] as const) {
        if (value !== undefined) { const date = new Date(value); if (Number.isNaN(date.getTime())) return res.status(400).json({ message: `${field} must be a valid date` }); season[field] = date; }
      }
      if (season.voting_start_at >= season.voting_end_at) return res.status(400).json({ message: "Voting end must be after voting start" });
      return res.json({ data: await repo.save(season) });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async deleteSeason(req: any, res: any) {
    try {
      const repo = AppDataSource.getRepository(AwardSeason);
      const season = await repo.findOneBy({ uuid: req.params.seasonUuid, deletedAt: IsNull() });
      if (!season) return res.status(404).json({ message: "Award season not found" });
      season.deletedAt = new Date(); await repo.save(season);
      return res.json({ message: "Award season deleted" });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async createCategory(req: any, res: any) {
    try {
      const { title, description, season_uuid } = req.body;
      if (!title?.trim() || !description?.trim()) return res.status(400).json({ message: "Title and description are required" });
      const repo = AppDataSource.getRepository(AwardCategory);
      if (season_uuid && !await AppDataSource.getRepository(AwardSeason).findOneBy({ uuid: season_uuid, deletedAt: IsNull() })) return res.status(400).json({ message: "Award season not found" });
      const category = repo.create({ uuid: uuidv4(), title: title.trim(), description: description.trim(), season_uuid: season_uuid || null, createdBy: req.data?.uuid });
      return res.status(201).json({ data: await repo.save(category) });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async updateCategory(req: any, res: any) {
    try {
      const repo = AppDataSource.getRepository(AwardCategory);
      const category = await repo.findOneBy({ uuid: req.params.uuid, deletedAt: IsNull() });
      if (!category) return res.status(404).json({ message: "Category not found" });
      const { title, description, season_uuid } = req.body;
      if (title !== undefined) { if (!title.trim()) return res.status(400).json({ message: "Title is required" }); category.title = title.trim(); }
      if (description !== undefined) { if (!description.trim()) return res.status(400).json({ message: "Description is required" }); category.description = description.trim(); }
      if (season_uuid !== undefined) {
        if (season_uuid && !await AppDataSource.getRepository(AwardSeason).findOneBy({ uuid: season_uuid, deletedAt: IsNull() })) return res.status(400).json({ message: "Award season not found" });
        category.season_uuid = season_uuid || null;
      }
      return res.json({ data: await repo.save(category) });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async deleteCategory(req: any, res: any) {
    try {
      const repo = AppDataSource.getRepository(AwardCategory);
      const category = await repo.findOneBy({ uuid: req.params.uuid, deletedAt: IsNull() });
      if (!category) return res.status(404).json({ message: "Category not found" });
      category.deletedAt = new Date(); await repo.save(category);
      return res.json({ message: "Award category deleted" });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async createNominee(req: any, res: any) {
    try {
      const { title, description, cover_image, player_uuids, enabled } = req.body;
      const category = await AppDataSource.getRepository(AwardCategory).findOneBy({ uuid: req.params.categoryUuid, deletedAt: IsNull() });
      if (!category) return res.status(404).json({ message: "Category not found" });
      if (player_uuids !== undefined && (!Array.isArray(player_uuids) || player_uuids.some((uuid: unknown) => typeof uuid !== "string" || !uuid)))
        return res.status(400).json({ message: "Player UUIDs must be valid" });
      const selectedPlayerUuids: string[] = player_uuids || [];
      if (new Set(selectedPlayerUuids).size !== selectedPlayerUuids.length) return res.status(400).json({ message: "Player UUIDs must be unique" });
      const players = selectedPlayerUuids.length ? await AppDataSource.getRepository(Player).findBy({ uuid: In(selectedPlayerUuids) }) : [];
      if (players.length !== selectedPlayerUuids.length) return res.status(400).json({ message: "One or more players were not found" });
      const nomineeRepo = AppDataSource.getRepository(AwardNominee);
      const playerNames = selectedPlayerUuids.map(uuid => players.find(player => player.uuid === uuid)?.name).filter(Boolean);
      const nomineeTitle = typeof title === "string" && title.trim() ? title.trim() : playerNames.join(" & ");
      if (!nomineeTitle) return res.status(400).json({ message: "Nominee title is required" });
      if (cover_image !== undefined && typeof cover_image !== "string") return res.status(400).json({ message: "Cover image must be a string" });
      if (enabled !== undefined && typeof enabled !== "boolean") return res.status(400).json({ message: "Enabled must be true or false" });
      const nominee = nomineeRepo.create({ uuid: uuidv4(), category_uuid: category.uuid, title: nomineeTitle, description: description || null, cover_image: cover_image?.trim() || "", enabled: enabled ?? true });
      await nomineeRepo.save(nominee);
      const linkRepo = AppDataSource.getRepository(AwardNomineePlayer);
      await linkRepo.save(players.map(player => linkRepo.create({ nominee_uuid: nominee.uuid, player_uuid: player.uuid })));
      const data = await nomineeRepo.findOne({ where: { uuid: nominee.uuid }, relations: { players: { player: true } } });
      return res.status(201).json({ data: data && safeNominee(data) });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async listNominees(req: any, res: any) {
    try {
      const category = await AppDataSource.getRepository(AwardCategory).findOneBy({ uuid: req.params.categoryUuid, deletedAt: IsNull() });
      if (!category) return res.status(404).json({ message: "Category not found" });
      const nominees = await AppDataSource.getRepository(AwardNominee).find({
        where: { category_uuid: category.uuid, deletedAt: IsNull() },
        relations: { players: { player: true } }, order: { createdAt: "DESC" },
      });
      const data = await Promise.all(nominees.map(async nominee => ({
        ...safeNominee(nominee),
        voteCount: await AppDataSource.getRepository(AwardVote).countBy({ nominee_uuid: nominee.uuid, invalid: false }),
      })));
      return res.json({ data });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async nomineeDetail(req: any, res: any) {
    try {
      const data = await AppDataSource.getRepository(AwardNominee).findOne({
        where: { uuid: req.params.nomineeUuid, category_uuid: req.params.categoryUuid, deletedAt: IsNull() },
        relations: { players: { player: true } },
      });
      if (!data) return res.status(404).json({ message: "Nominee not found" });
      const voteCount = await AppDataSource.getRepository(AwardVote).countBy({ nominee_uuid: data.uuid, invalid: false });
      return res.json({ data: { ...safeNominee(data), voteCount } });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async nomineeVoters(req: any, res: any) {
    try {
      const nominee = await AppDataSource.getRepository(AwardNominee).findOneBy({
        uuid: req.params.nomineeUuid,
        category_uuid: req.params.categoryUuid,
        deletedAt: IsNull(),
      });
      if (!nominee) return res.status(404).json({ message: "Nominee not found" });

      const voters = await AppDataSource.getRepository(AwardVote).createQueryBuilder("vote")
        .innerJoin("vote.voter", "voter")
        .where("vote.nominee_uuid = :nomineeUuid", { nomineeUuid: nominee.uuid })
        .select([
          "voter.uuid AS uuid",
          "voter.name AS name",
          "voter.media_url AS media_url",
          "vote.invalid AS invalid",
        ])
        .orderBy("vote.createdAt", "ASC")
        .getRawMany();

      return res.json({ data: voters });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async revokeNomineeVotes(req: any, res: any) {
    try {
      const { categoryUuid, nomineeUuid } = req.params;
      const scope = req.body?.scope;
      const voterUuid = req.body?.voterUuid;
      if (scope !== "category" && scope !== "season") return res.status(400).json({ message: "Scope must be category or season" });
      if (typeof voterUuid !== "string" || !voterUuid) return res.status(400).json({ message: "Voter UUID is required" });
      const category = await AppDataSource.getRepository(AwardCategory).findOneBy({ uuid: categoryUuid, deletedAt: IsNull() });
      if (!category) return res.status(404).json({ message: "Category not found" });
      const nominee = await AppDataSource.getRepository(AwardNominee).findOneBy({ uuid: nomineeUuid, category_uuid: categoryUuid, deletedAt: IsNull() });
      if (!nominee) return res.status(404).json({ message: "Nominee not found" });
      const voteRepo = AppDataSource.getRepository(AwardVote);
      const voterVote = await voteRepo.findOneBy({ nominee_uuid: nomineeUuid, category_uuid: categoryUuid, voter_uuid: voterUuid });
      if (!voterVote) return res.status(404).json({ message: "Voter's vote not found for this nominee" });
      const categoryUuids = scope === "category" ? [category.uuid] : category.season_uuid
        ? (await AppDataSource.getRepository(AwardCategory).findBy({ season_uuid: category.season_uuid, deletedAt: IsNull() })).map(item => item.uuid)
        : [category.uuid];
      const result = await voteRepo.createQueryBuilder()
        .update(AwardVote).set({ invalid: true })
        .where("voter_uuid = :voterUuid", { voterUuid })
        .andWhere("category_uuid IN (:...categoryUuids)", { categoryUuids })
        .andWhere("invalid = :invalid", { invalid: false }).execute();
      return res.json({ message: "Votes revoked", updated: result.affected || 0 });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async updateNominee(req: any, res: any) {
    try {
      const nomineeRepo = AppDataSource.getRepository(AwardNominee);
      const nominee = await nomineeRepo.findOneBy({
        uuid: req.params.nomineeUuid, category_uuid: req.params.categoryUuid, deletedAt: IsNull(),
      });
      if (!nominee) return res.status(404).json({ message: "Nominee not found" });
      const { title, description, cover_image, player_uuids, enabled } = req.body;
      if (description !== undefined) nominee.description = typeof description === "string" && description.trim() ? description.trim() : null;
      if (title !== undefined) {
        if (typeof title !== "string" || !title.trim()) return res.status(400).json({ message: "Nominee title is required" });
        nominee.title = title.trim();
      }
      if (cover_image !== undefined) {
        if (typeof cover_image !== "string") return res.status(400).json({ message: "Cover image must be a string" });
        nominee.cover_image = cover_image.trim();
      }
      if (enabled !== undefined) { if (typeof enabled !== "boolean") return res.status(400).json({ message: "Enabled must be true or false" }); nominee.enabled = enabled; }
      if (player_uuids !== undefined) {
        if (!Array.isArray(player_uuids) || player_uuids.some((uuid: unknown) => typeof uuid !== "string" || !uuid))
          return res.status(400).json({ message: "Player UUIDs must be valid" });
        if (new Set(player_uuids).size !== player_uuids.length) return res.status(400).json({ message: "Player UUIDs must be unique" });
        const players = player_uuids.length ? await AppDataSource.getRepository(Player).findBy({ uuid: In(player_uuids) }) : [];
        if (players.length !== player_uuids.length) return res.status(400).json({ message: "One or more players were not found" });
        await AppDataSource.getRepository(AwardNomineePlayer).delete({ nominee_uuid: nominee.uuid });
        await AppDataSource.getRepository(AwardNomineePlayer).save(players.map(player => ({ nominee_uuid: nominee.uuid, player_uuid: player.uuid })));
      }
      await nomineeRepo.save(nominee);
      const data = await nomineeRepo.findOne({ where: { uuid: nominee.uuid }, relations: { players: { player: true } } });
      return res.json({ data: data && safeNominee(data) });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async stepDownNominee(req: any, res: any) {
    try {
      const nomineeRepo = AppDataSource.getRepository(AwardNominee);
      const nominee = await nomineeRepo.findOneBy({
        uuid: req.params.nomineeUuid,
        category_uuid: req.params.categoryUuid,
        deletedAt: IsNull(),
      });
      if (!nominee) return res.status(404).json({ message: "Nominee not found" });
      if (nominee.stepped_down) return res.json({ message: "Nominee has already stepped down", data: nominee });
      nominee.stepped_down = true;
      nominee.enabled = false;
      return res.json({ message: "Nominee stepped down", data: await nomineeRepo.save(nominee) });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async stepUpNominee(req: any, res: any) {
    try {
      const nomineeRepo = AppDataSource.getRepository(AwardNominee);
      const nominee = await nomineeRepo.findOneBy({
        uuid: req.params.nomineeUuid,
        category_uuid: req.params.categoryUuid,
        deletedAt: IsNull(),
      });
      if (!nominee) return res.status(404).json({ message: "Nominee not found" });
      if (!nominee.stepped_down) return res.json({ message: "Nominee has not stepped down", data: nominee });
      nominee.stepped_down = false;
      nominee.enabled = true;
      return res.json({ message: "Nominee stepped up", data: await nomineeRepo.save(nominee) });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async deleteNominee(req: any, res: any) {
    try {
      const repo = AppDataSource.getRepository(AwardNominee);
      const nominee = await repo.findOneBy({ uuid: req.params.nomineeUuid, category_uuid: req.params.categoryUuid, deletedAt: IsNull() });
      if (!nominee) return res.status(404).json({ message: "Nominee not found" });
      nominee.deletedAt = new Date(); await repo.save(nominee);
      return res.json({ message: "Nominee deleted" });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async resetCategoryVotes(req: any, res: any) {
    try {
      const category = await AppDataSource.getRepository(AwardCategory).findOneBy({ uuid: req.params.uuid, deletedAt: IsNull() });
      if (!category) return res.status(404).json({ message: "Category not found" });
      const result = await AppDataSource.getRepository(AwardVote).delete({ category_uuid: category.uuid });
      return res.json({ message: "Category votes reset", deleted: result.affected || 0 });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async resetSeasonVotes(req: any, res: any) {
    try {
      const season = await AppDataSource.getRepository(AwardSeason).findOneBy({ uuid: req.params.seasonUuid, deletedAt: IsNull() });
      if (!season) return res.status(404).json({ message: "Award season not found" });
      const categories = await AppDataSource.getRepository(AwardCategory).findBy({ season_uuid: season.uuid, deletedAt: IsNull() });
      const result = categories.length
        ? await AppDataSource.getRepository(AwardVote).createQueryBuilder().delete().where("category_uuid IN (:...categoryUuids)", { categoryUuids: categories.map(category => category.uuid) }).execute()
        : { affected: 0 };
      return res.json({ message: "Award season votes reset", deleted: result.affected || 0 });
    } catch (e: any) { return res.status(400).json({ message: e.message }); }
  }

  async vote(req: any, res: any) {
    const voterUuid = req.data?.uuid;
    try {
      if (!voterUuid) return res.status(401).json({ message: "Authenticated player is required to vote" });
      const nominee = await AppDataSource.getRepository(AwardNominee).findOneBy({ uuid: req.params.nomineeUuid, category_uuid: req.params.categoryUuid, deletedAt: IsNull() });
      if (!nominee) return res.status(404).json({ message: "Nominee not found in this category" });
      if (!nominee.enabled) return res.status(403).json({ message: "This nominee is not available for voting" });
      const category = await AppDataSource.getRepository(AwardCategory).findOne({ where: { uuid: req.params.categoryUuid, deletedAt: IsNull() }, relations: { season: true } });
      if (category?.season) {
        const now = new Date();
        if (category.season.deletedAt || now < category.season.voting_start_at || now > category.season.voting_end_at)
          return res.status(403).json({ message: "Voting is not open for this award season" });
      }
      const repo = AppDataSource.getRepository(AwardVote);
      if (await repo.findOneBy({ category_uuid: req.params.categoryUuid, voter_uuid: voterUuid }))
        return res.status(409).json({ message: "You have already voted in this category" });
      const vote = repo.create({ category_uuid: req.params.categoryUuid, nominee_uuid: nominee.uuid, voter_uuid: voterUuid });
      await repo.save(vote);
      return res.status(201).json({ message: "Vote recorded", data: vote });
    } catch (e: any) {
      if (e.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "You have already voted in this category" });
      return res.status(400).json({ message: e.message });
    }
  }
}
