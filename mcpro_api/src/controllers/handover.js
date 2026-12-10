const { db, models: m } = require("../models");
const { Op, ensure, send, today } = require("../services/http");
const { audit, findUnit } = require("../services/access");
const { notify, unitBuyers } = require("../services/delivery");
const { bastPdf } = require("../services/reports");
const { stored } = require("../services/uploads");
const { getUnitDetails } = require("../services/units");
const storage = require("../config/storage");

async function confirmHandover(req, res) {
  const value = req.input;
  const now = new Date();
  let file;
  try {
    await db.transaction(async (transaction) => {
      const unit = await findUnit(req, req.params.unitId, {
        lock: true,
        transaction,
      });
      if (unit.bast_signed_at) {
        ensure(
          unit.bast_signer_id === req.actor.id &&
            unit.bast_signer_name.normalize("NFKC").toLowerCase() ===
              value.signerName.normalize("NFKC").toLowerCase() &&
            unit.bast_signed_date === value.handoverDate &&
            unit.bast_notes === value.notes,
          409,
          "Unit sudah diserahterimakan.",
        );
        return;
      }
      ensure(
        unit.overall_progress === 100,
        409,
        "Progres unit belum 100% dan disetujui.",
      );
      const pending = await m.tickets.count({
        where: {
          unit_id: unit.id,
          type: "defect",
          status: { [Op.ne]: "verified" },
        },
        transaction,
      });
      ensure(!pending, 409, "Defect masih harus diperbaiki.");
      const project = await m.projects.findByPk(unit.project_id, {
        transaction,
      });
      const day = today(project.timezone, now);
      ensure(
        value.handoverDate === day &&
          value.signerName.normalize("NFKC").toLowerCase() ===
            req.actor.name.normalize("NFKC").toLowerCase(),
        422,
        "Gunakan nama akun buyer dan tanggal serah terima hari ini.",
      );
      const number = "BAST/" + day.slice(0, 4) + "/" + unit.id;
      await unit.update(
        {
          bast_signed_at: now,
          bast_number: number,
          bast_signer_name: req.actor.name,
          bast_signer_id: req.actor.id,
          bast_signed_date: day,
          bast_notes: value.notes,
        },
        { transaction },
      );
      const output = await bastPdf(unit, project);
      file = await stored("bast", output, ["application/pdf"]);
      await m.documents.create(
        {
          unit_id: unit.id,
          project_id: unit.project_id,
          category: "BAST",
          title: "Berita Acara Serah Terima " + unit.code,
          storage_key: file.key,
          content_type: file.type,
          file_size: file.size,
          verified: true,
          uploaded_by: req.actor.id,
        },
        { transaction },
      );
      await audit(req, "handover", "unit", unit, transaction, null, {
        bastNumber: number,
        handoverDate: day,
      });
      await notify(
        await unitBuyers(unit.id, transaction),
        {
          key: "handover:" + unit.id,
          category: "handover",
          title: "Serah terima " + unit.code,
          body: "BAST tersedia pada dokumen unit.",
          unitId: unit.id,
          projectId: unit.project_id,
        },
        transaction,
      );
    });
  } catch (error) {
    if (file) await storage.remove(file.key).catch(() => {});
    throw error;
  }
  return send(res, await getUnitDetails(req, req.params.unitId));
}

module.exports = { confirmHandover };
