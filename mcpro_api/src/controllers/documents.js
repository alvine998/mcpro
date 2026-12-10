const { db, models: m } = require("../models");
const {
  Op,
  ensure,
  list,
  match,
  order,
  page,
  send,
} = require("../services/http");
const { audit, findUnit, projectAccess } = require("../services/access");
const { mime, stored, withFile } = require("../services/uploads");
const storage = require("../config/storage");
const dto = require("../services/dto");

function scopedDocuments(req) {
  const query = req.queryInput || {};
  const buyer = req.actor.role.code === "buyer";
  return {
    [Op.and]: [
      ...(req.scope.projects ? [{ project_id: req.scope.projects }] : []),
      ...(buyer
        ? [
            {
              verified: true,
              archived: false,
              [Op.or]: [
                { unit_id: req.scope.units },
                { unit_id: null, category: ["PBG", "Denah"] },
              ],
            },
          ]
        : []),
      {
        ...(query.projectId && { project_id: query.projectId }),
        ...(query.unitId && { unit_id: query.unitId }),
        ...(query.category && { category: query.category }),
        ...(query.archived && { archived: query.archived === "true" }),
        ...match(query, ["title"]),
      },
    ],
  };
}

function documentDto(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    projectId: row.project_id,
    unitCode: row.unit?.code,
    projectName: row.project?.name,
    category: row.category,
    title: row.title,
    fileSize: row.file_size + " B",
    fileSizeBytes: row.file_size,
    uploadedAt: row.created_at,
    verified: row.verified,
    archived: row.archived,
    fileUrl: dto.url("/documents/" + row.id + "/download"),
  };
}

async function listDocuments(req, res) {
  const result = await m.documents.findAndCountAll({
    where: scopedDocuments(req),
    include: ["unit", "project"],
    ...page(req.queryInput),
    order: order(req.queryInput, { uploadedAt: "created_at", title: "title" }, [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ]),
  });
  return list(res, result.rows, result.count, req.queryInput, documentDto);
}

async function uploadDocument(req, res) {
  const value = req.input;
  projectAccess(req, value.projectId);
  ensure(
    await m.projects.findByPk(value.projectId),
    404,
    "Proyek tidak ditemukan.",
  );
  if (value.unitId) {
    const unit = await findUnit(req, value.unitId);
    ensure(
      unit.project_id === value.projectId,
      422,
      "Unit tidak sesuai proyek.",
    );
  }
  ensure(req.file, 422, "Unggah berkas dokumen.");
  const file = await stored("documents", req.file.buffer, mime.document);
  const row = await withFile(file, () =>
    db.transaction(async (transaction) => {
      const item = await m.documents.create(
        {
          project_id: value.projectId,
          unit_id: value.unitId,
          category: value.category,
          title: value.title,
          storage_key: file.key,
          content_type: file.type,
          file_size: file.size,
          uploaded_by: req.actor.id,
        },
        { transaction },
      );
      await audit(
        req,
        "upload",
        "document",
        item,
        transaction,
        null,
        documentDto(item),
      );
      return item;
    }),
  );
  return send(res, documentDto(row), { status: 201 });
}

async function updateDocument(req, res) {
  const row = await db.transaction(async (transaction) => {
    const item = await m.documents.findOne({
      where: { [Op.and]: [{ id: req.params.id }, scopedDocuments(req)] },
      lock: true,
      transaction,
    });
    ensure(item, 404, "Dokumen tidak ditemukan.");
    const before = documentDto(item);
    await item.update(req.input, { transaction });
    await audit(
      req,
      "update",
      "document",
      item,
      transaction,
      before,
      documentDto(item),
    );
    return item;
  });
  return send(res, documentDto(row));
}

async function downloadDocument(req, res) {
  const row = await m.documents.findOne({
    where: { [Op.and]: [{ id: req.params.id }, scopedDocuments(req)] },
    include: ["unit", "project"],
  });
  ensure(row?.storage_key, 404, "Dokumen tidak ditemukan.");
  const ext = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  }[row.content_type];
  return storage.download(
    req,
    res,
    row.storage_key,
    row.content_type,
    row.category + "-" + row.id + "." + ext,
  );
}

module.exports = {
  listDocuments,
  uploadDocument,
  updateDocument,
  downloadDocument,
};
