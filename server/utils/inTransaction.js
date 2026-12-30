const connection = require('../config/db');

const inTransaction = async (work) => {
    const db = await connection.promise().getConnection();
    try {
        await db.beginTransaction();
        const result = await work(db);
        await db.commit();
        return result;
    } catch (error) {
        await db.rollback().catch(() => {});
        throw error;
    } finally {
        db.release();
    }
};

module.exports = { inTransaction };
