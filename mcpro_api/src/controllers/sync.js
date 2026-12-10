const { ApiError, z, send } = require("../services/http");
const { offlineKey } = require("../services/idempotency");
const { syncProgress } = require("../services/progress");
const { syncMedia } = require("../services/media");
const { syncReport, syncDefect } = require("../services/field");

const operations = {
  progress_update: syncProgress,
  geotag_photo: syncMedia,
  daily_report: syncReport,
  defect_log: syncDefect,
};

const syncItem = z.object({
  clientOfflineId: offlineKey,
  actionType: z.enum([
    "progress_update",
    "geotag_photo",
    "daily_report",
    "defect_log",
  ]),
  payload: z.record(z.string(), z.unknown()),
});

async function syncBatch(req, res) {
  const results = [];
  for (const [index, raw] of req.input.items.entries()) {
    try {
      const item = syncItem.parse(raw);
      const result = await operations[item.actionType](
        req,
        item.payload,
        item.clientOfflineId,
      );
      results.push({
        index,
        clientOfflineId: item.clientOfflineId,
        status: "synced",
        ...result,
      });
    } catch (error) {
      const expected = error instanceof ApiError || error instanceof z.ZodError;
      if (!expected)
        req.log?.error(
          { errorName: error.name, code: error.original?.code },
          "Offline operation failed",
        );
      results.push({
        index,
        clientOfflineId:
          typeof raw?.clientOfflineId === "string"
            ? raw.clientOfflineId.slice(0, 100)
            : null,
        status: "failed",
        httpStatus: error.status || (expected ? 422 : 500),
        message:
          error instanceof ApiError
            ? error.message
            : expected
              ? "Payload operasi offline tidak valid."
              : "Operasi tidak dapat disimpan.",
      });
    }
  }
  return send(res, results, {
    toastType: results.some((result) => result.status === "failed")
      ? "warning"
      : "success",
  });
}

module.exports = { syncBatch };
