const bcrypt = require("bcryptjs");
const { env } = require("../config/env");
const { defaultTemplateId } = require("../services/default-template");

const demoId = (sequence) =>
  "d28e17f0-7156-4acd-8d4b-" + String(sequence).padStart(12, "0");
module.exports = {
  async up(query) {
    if (!env.DEMO_SEED || env.NODE_ENV === "production")
      throw new Error("Demo pilot requires DEMO_SEED=true outside production.");
    if (
      Buffer.byteLength(env.DEMO_PASSWORD) < 12 ||
      Buffer.byteLength(env.DEMO_PASSWORD) > 72
    )
      throw new Error("Set DEMO_PASSWORD to 12-72 bytes.");
    const { sequelize } = query;
    const password = await bcrypt.hash(env.DEMO_PASSWORD, 12);
    await sequelize.transaction(async (transaction) => {
      const now = new Date();
      const insert = (table, rows) =>
        query.bulkInsert(
          table,
          rows.map((row) => ({ created_at: now, updated_at: now, ...row })),
          { transaction },
        );
      const [roles] = await sequelize.query(
        "SELECT id, code, name FROM roles ORDER BY code",
        { transaction },
      );
      const [items] = await sequelize.query(
        "SELECT * FROM milestone_template_items WHERE template_id = :id",
        { replacements: { id: defaultTemplateId }, transaction },
      );
      const project = demoId(1);
      const cluster = demoId(2);
      const type = demoId(3);
      const users = roles.map((role, index) => ({
        id: demoId(10 + index),
        role_id: role.id,
        name: role.name + " Demo",
        email: role.code + "@midland.example",
        password_hash: role.code === "buyer" ? null : password,
      }));
      await insert("users", users);
      const getUser = (code) =>
        users[roles.findIndex((row) => row.code === code)].id;
      await insert("projects", [
        {
          id: project,
          code: "DEMO",
          name: "Midland Pilot",
          address: "Jakarta",
          latitude: -6.19,
          longitude: 106.82,
          timezone: "Asia/Jakarta",
          total_units: 2,
        },
      ]);
      await insert("cluster_blocks", [
        {
          id: cluster,
          project_id: project,
          cluster_name: "Akasia",
          block_name: "A",
        },
      ]);
      await insert("unit_types", [
        {
          id: type,
          project_id: project,
          name: "Tipe 60",
          land_area_m2: 90,
          building_area_m2: 60,
        },
      ]);
      await insert(
        "project_members",
        ["pm", "marketing", "finance", "field_supervisor"].map(
          (role, index) => ({
            id: demoId(20 + index),
            project_id: project,
            user_id: getUser(role),
          }),
        ),
      );
      await insert(
        "units",
        [30, 31].map((index, offset) => ({
          id: demoId(index),
          project_id: project,
          cluster_block_id: cluster,
          unit_type_id: type,
          code: "A-0" + (offset + 1),
          supervisor_id: getUser("field_supervisor"),
          marketing_id: getUser("marketing"),
          contractor_name: "Kontraktor Pilot",
          latitude: -6.19 + offset / 1000,
          longitude: 106.82,
          sale_type: offset ? "available" : "cash",
        })),
      );
      await insert("buyers", [{ id: demoId(40), user_id: getUser("buyer") }]);
      await insert("unit_buyers", [
        { id: demoId(41), unit_id: demoId(30), buyer_id: demoId(40) },
      ]);
      await insert(
        "milestones",
        [30, 31].flatMap((unit, index) =>
          items.map((item) => ({
            id: demoId(50 + index * 10 + item.order_no),
            unit_id: demoId(unit),
            order_no: item.order_no,
            name: item.name,
            weight_percent: item.weight_percent,
            sub_items_json:
              typeof item.sub_items_json === "string"
                ? item.sub_items_json
                : JSON.stringify(item.sub_items_json),
          })),
        ),
      );
    });
  },
  async down(query, Sequelize) {
    await query.sequelize.transaction(async (transaction) => {
      for (const [table, ids] of [
        ["unit_buyers", [41]],
        ["buyers", [40]],
        ["units", [30, 31]],
        ["project_members", [20, 21, 22, 23]],
        ["unit_types", [3]],
        ["cluster_blocks", [2]],
        ["projects", [1]],
        ["users", [10, 11, 12, 13, 14, 15, 16]],
      ])
        await query.bulkDelete(
          table,
          { id: { [Sequelize.Op.in]: ids.map(demoId) } },
          { transaction },
        );
    });
  },
};
