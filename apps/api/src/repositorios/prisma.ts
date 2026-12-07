import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../generated/prisma/client.js";
import { URL_BANCO } from "../config.js";

// Único ponto que conhece o banco. Trocar adapter/provider aqui ao migrar para PostgreSQL.
export const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url: URL_BANCO }) });
