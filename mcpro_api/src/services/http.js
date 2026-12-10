const { z, ZodError } = require("zod");
const {
  Op,
  UniqueConstraintError,
  ForeignKeyConstraintError,
} = require("sequelize");
const { MulterError } = require("multer");

class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
function ensure(condition, status, message) {
  if (!condition) throw new ApiError(status, message);
}
const id = z.uuid();
const date = z.iso.date();
const timezone = z.enum(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"]);
const roles = z.enum([
  "buyer",
  "field_supervisor",
  "pm",
  "marketing",
  "admin",
  "finance",
  "owner",
]);
const line = (max = 160) => z.string().trim().min(1).max(max);
const note = z.string().trim().max(5000);
const percent = z.number().min(0).max(100);
const numeric = (min, max) =>
  z.preprocess((value) => {
    if (typeof value === "string" && value.trim()) return Number(value);
    return value;
  }, z.number().min(min).max(max));
const coordinates = z.object({
  latitude: numeric(-90, 90),
  longitude: numeric(-180, 180),
  addressLabel: z.string().trim().max(255).default(""),
});
const filters = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25),
  q: z.string().trim().max(160).optional(),
  search: z.string().trim().max(160).optional(),
  projectId: id.optional(),
  clusterId: id.optional(),
  unitId: id.optional(),
  dateFrom: date.optional(),
  dateTo: date.optional(),
  from: date.optional(),
  to: date.optional(),
  sort: z.string().max(40).optional(),
  sortBy: z.string().max(40).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
  direction: z.enum(["asc", "desc"]).optional(),
});
function page(query) {
  return { limit: query.limit, offset: (query.page - 1) * query.limit };
}
function like(term) {
  return { [Op.like]: "%" + term.replace(/[\\%_]/g, "\\$&") + "%" };
}
function match(query, attributes) {
  const value = query.q || query.search;
  return value
    ? { [Op.or]: attributes.map((attribute) => ({ [attribute]: like(value) })) }
    : {};
}
function range(from, to) {
  if (from && to) ensure(from <= to, 422, "Rentang tanggal tidak valid.");
  return { ...(from && { [Op.gte]: from }), ...(to && { [Op.lte]: to }) };
}
function order(query, mapping, fallback) {
  const sort = query.sort || query.sortBy;
  if (!sort) return fallback;
  const field = Object.hasOwn(mapping, sort) && mapping[sort];
  ensure(field, 422, "Kolom urutan tidak valid.");
  return [
    [field, (query.direction || query.sortOrder) === "desc" ? "DESC" : "ASC"],
    ["id", "ASC"],
  ];
}
function send(res, data, options = {}) {
  const {
    status = 200,
    message = "Berhasil.",
    toastType = "success",
    pagination,
  } = options;
  return res.status(status).json({
    success: true,
    message,
    toastType,
    data,
    timestamp: new Date().toISOString(),
    ...(pagination && { pagination }),
  });
}
function list(res, rows, total, query, map = (row) => row) {
  return send(res, rows.map(map), {
    toastType: "info",
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  });
}
function failure(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let message = error.message;
  let data = error.details || null;
  if (error instanceof ZodError) {
    status = 422;
    message = "Periksa kembali data yang dikirim.";
    data = {
      issues: error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    };
  } else if (error instanceof MulterError) {
    status = error.code === "LIMIT_FILE_SIZE" ? 413 : 422;
    message = "Unggahan tidak dapat diproses.";
  } else if (
    error instanceof UniqueConstraintError ||
    error instanceof ForeignKeyConstraintError
  ) {
    status = 409;
    message = "Data duplikat atau masih digunakan.";
  } else if (status === 400 && error.type === "entity.parse.failed") {
    message = "JSON tidak valid.";
  }
  if (status >= 500) {
    req.log?.error(
      { code: error.original?.code || error.code, errorName: error.name },
      "Request failed",
    );
    if (status === 500) message = "Terjadi kesalahan pada layanan.";
  }
  return res.status(status).json({
    success: false,
    message,
    toastType: status === 429 ? "warning" : "error",
    data,
    timestamp: new Date().toISOString(),
  });
}
function today(zone = "Asia/Jakarta", now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
const dayMs = 86400000;
function dayDiff(start, end) {
  return Math.round((Date.parse(end) - Date.parse(start)) / dayMs);
}
function dayAdd(day, days) {
  return new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10);
}
module.exports = {
  z,
  Op,
  ApiError,
  ensure,
  id,
  date,
  timezone,
  roles,
  line,
  note,
  percent,
  numeric,
  coordinates,
  filters,
  page,
  like,
  match,
  range,
  order,
  send,
  list,
  failure,
  today,
  dayDiff,
  dayAdd,
};
