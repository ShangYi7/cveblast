import { READONLY_QUERIES } from "./contracts";
/** 精確允許清單不接受註解、大小寫改寫、多語句或任意 CALL。 */
export function validateReadonlyQuery(query: string): void {
  if (!READONLY_QUERIES.some((allowed) => allowed === query))
    throw new Error("CYPHER_NOT_ALLOWLISTED");
}
