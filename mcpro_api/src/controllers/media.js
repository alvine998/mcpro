const { models: m } = require("../models");
const { Op, page, order, send, list, ensure } = require("../services/http");
const {
  audit,
  canInspect,
  findUnit,
  unitJoin,
  unitQueryFilter,
} = require("../services/access");
const { picture, movie, stored, withFile } = require("../services/uploads");
const { digest } = require("../services/crypto");
const { idempotent } = require("../services/idempotency");
const storage = require("../config/storage");
const dto = require("../services/dto");

const mediaIncludes = (req) => [
  unitJoin(req, unitQueryFilter(req.queryInput), ["project"]),
  "milestone",
  { association: "uploader", attributes: ["name"] },
];

function mediaVisibility(req) {
  if (!canInspect(req)) return { approval_status: "approved" };
  if (req.actor.role.code === "field_supervisor")
    return {
      [Op.or]: [{ approval_status: "approved" }, { uploaded_by: req.actor.id }],
    };
  return {};
}

async function mediaById(req, id) {
  const row = await m.media_files.findOne({
    where: { id, ...mediaVisibility(req) },
    include: mediaIncludes(req),
  });
  ensure(row, 404, "Media tidak ditemukan.");
  return row;
}

async function listMedia(req, res) {
  const query = req.queryInput;
  const result = await m.media_files.findAndCountAll({
    where: {
      [Op.and]: [
        mediaVisibility(req),
        {
          ...(query.milestoneId && { milestone_id: query.milestoneId }),
          ...(query.progressUpdateId && {
            progress_update_id: query.progressUpdateId,
          }),
          ...(query.approvalStatus && {
            approval_status: query.approvalStatus,
          }),
        },
      ],
    },
    include: mediaIncludes(req),
    ...page(query),
    order: order(query, { takenAt: "taken_at" }, [
      ["taken_at", "DESC"],
      ["id", "DESC"],
    ]),
  });
  return list(res, result.rows, result.count, query, dto.media);
}

async function downloadMedia(req, res) {
  const row = await mediaById(req, req.params.id);
  return storage.download(req, res, row.storage_key, row.content_type);
}

async function uploadMedia(req, res) {
  ensure(req.file, 422, "Unggah berkas foto atau video.");
  const input = req.input;
  const unit = await findUnit(req, input.unitId, { include: ["project"] });
  ensure(
    !unit.bast_signed_at && input.takenAt.getTime() <= Date.now() + 300000,
    422,
    "Waktu pengambilan atau status unit tidak valid.",
  );
  ensure(
    await m.milestones.findOne({
      where: { id: input.milestoneId, unit_id: unit.id },
    }),
    404,
    "Milestone tidak ditemukan.",
  );
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: unit.project.timezone,
    dateStyle: "short",
    timeStyle: "long",
  }).format(input.takenAt);
  const stamp =
    local +
    " | " +
    input.latitude.toFixed(5) +
    ", " +
    input.longitude.toFixed(5);
  const photo = input.mediaType === "photo";
  const stampBuffer = photo
    ? await picture(req.file.buffer, stamp)
    : await movie(req.file.buffer, stamp);
  const file = await stored("progress", stampBuffer, [
    photo ? "image/jpeg" : "video/mp4",
  ]);
  const request = {
    ...input,
    takenAt: input.takenAt.toISOString(),
    contentHash: digest(req.file.buffer),
  };
  const result = await withFile(file, () =>
    idempotent(
      req.actor.id,
      input.clientOfflineId,
      "media_upload",
      request,
      async (transaction) => {
        const current = await findUnit(req, unit.id, {
          lock: true,
          transaction,
        });
        ensure(!current.bast_signed_at, 409, "Unit sudah diserahterimakan.");
        if (input.progressUpdateId) {
          const progress = await m.progress_updates.findOne({
            where: {
              id: input.progressUpdateId,
              unit_id: unit.id,
              milestone_id: input.milestoneId,
              submitted_by: req.actor.id,
            },
            transaction,
          });
          ensure(progress, 404, "Usulan progres tidak ditemukan.");
          ensure(
            progress.approval_status === "pending_pm",
            409,
            "Usulan progres sudah diputuskan.",
          );
        }
        const media = await m.media_files.create(
          {
            unit_id: unit.id,
            milestone_id: input.milestoneId,
            progress_update_id: input.progressUpdateId,
            media_type: input.mediaType,
            caption: input.caption,
            taken_at: input.takenAt,
            latitude: input.latitude,
            longitude: input.longitude,
            address_label: input.addressLabel,
            uploaded_by: req.actor.id,
            storage_key: file.key,
            content_type: file.type,
          },
          { transaction },
        );
        await audit(req, "upload_media", "unit", current, transaction, null, {
          mediaId: media.id,
          updateId: media.progress_update_id,
        });
        return { entityId: media.id, unitId: unit.id };
      },
    ),
  );
  if (result.replayed) await storage.remove(file.key).catch(() => {});
  return send(res, dto.media(await mediaById(req, result.entityId)), {
    status: result.replayed ? 200 : 201,
  });
}

module.exports = { listMedia, downloadMedia, uploadMedia };
