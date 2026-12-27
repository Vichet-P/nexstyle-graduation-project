// Retry only recognized rolled-back conflicts. Connection/commit ambiguity and
// business-rule failures must propagate without replaying the operation.
export const retryTransaction = async (operation) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (error.code !== "P2034" || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)));
    }
  }
};
