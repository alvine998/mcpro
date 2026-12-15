const { randomUUID } = require("node:crypto");
const { defaultTemplateId, stages } = require("../services/default-template");

const roles = {
  admin: "Administrator",
  pm: "Project Manager",
  marketing: "Marketing",
  finance: "Finance",
  owner: "Owner",
  field_supervisor: "Pengawas Lapangan",
  buyer: "Buyer",
};
module.exports = {
  async up(query) {
    const { sequelize } = query;
    await sequelize.transaction(async (transaction) => {
      const now = new Date();
      const timestamps = { created_at: now, updated_at: now };
      const [existing] = await sequelize.query("SELECT code FROM roles", {
        transaction,
      });
      const missing = Object.entries(roles).filter(
        ([code]) => !existing.some((row) => row.code === code),
      );
      if (missing.length)
        await query.bulkInsert(
          "roles",
          missing.map(([code, name]) => ({
            id: randomUUID(),
            code,
            name,
            ...timestamps,
          })),
          { transaction },
        );
      const [templates] = await sequelize.query(
        "SELECT id FROM milestone_templates WHERE id = :id",
        {
          replacements: { id: defaultTemplateId },
          transaction,
        },
      );
      if (!templates.length) {
        await query.bulkInsert(
          "milestone_templates",
          [
            {
              ...timestamps,
              id: defaultTemplateId,
              name: "Standar Midland",
              is_default: true,
            },
          ],
          { transaction },
        );
        await query.bulkInsert(
          "milestone_template_items",
          stages.map(([name, weight, checklist], index) => ({
            ...timestamps,
            id: randomUUID(),
            template_id: defaultTemplateId,
            order_no: index + 1,
            name,
            weight_percent: weight,
            sub_items_json: JSON.stringify(
              checklist.map((title) => ({
                id: randomUUID(),
                title,
                completed: false,
              })),
            ),
          })),
          { transaction },
        );
      }
    });
  },
  async down(query, Sequelize) {
    await query.sequelize.transaction(async (transaction) => {
      await query.bulkDelete(
        "milestone_templates",
        { id: defaultTemplateId },
        { transaction },
      );
      await query.bulkDelete(
        "roles",
        { code: { [Sequelize.Op.in]: Object.keys(roles) } },
        { transaction },
      );
    });
  },
};
