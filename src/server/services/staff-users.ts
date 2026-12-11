import { asc, sql } from "drizzle-orm";
import { db, schema } from "../db";
/** المستخدمون المرشحون للأدوار الإشرافية: من يملك أي دور غير «عضو» أو «ولي أمر» */
export async function staffCandidates() {
  return db.select({ id: schema.users.id, fullName: schema.users.fullName }).from(schema.users)
    .where(sql`${schema.users.status} = 'active' and exists (select 1 from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = ${schema.users.id} and r.key not in ('member','guardian'))`)
    .orderBy(asc(schema.users.fullName));
}
