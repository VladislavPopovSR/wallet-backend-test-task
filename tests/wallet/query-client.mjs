export function queryClient(db) {
  return {
    async $queryRaw(query) {
      const result = await db.query(query.text, query.values);
      return result.rows;
    },
  };
}
