import "server-only";
import { cache } from "react";
import { listIssues, listRubrics } from "./articles";

/** Шапка, подвал и страница спрашивают одно и то же: за один показ база отвечает один раз. */
export const getRubrics = cache(listRubrics);
export const getIssues = cache(() => listIssues());
