import { db, logger } from '@paye/shared';

const createTables = async () => {
  try {
    // Create users table
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create expenses table
    await db.query(`
      CREATE TABLE IF NOT EXISTS expenses (
        id UUID PRIMARY KEY,
        owner_id UUID NOT NULL REFERENCES users(id),
        title VARCHAR(120) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
        note TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create expense_share table
    await db.query(`
      CREATE TABLE IF NOT EXISTS expense_share (
        id UUID PRIMARY KEY,
        expense_id UUID NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id),
        owed_to_user_id UUID NOT NULL REFERENCES users(id),
        amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
        status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACKED', 'PAID')),
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create notifications table
    await db.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id UUID PRIMARY KEY,
        user_id UUID NOT NULL REFERENCES users(id),
        type VARCHAR(40) NOT NULL,
        title VARCHAR(120) NOT NULL,
        message TEXT NOT NULL,
        entity_type VARCHAR(40),
        entity_id UUID,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create indexes
    await db.query(`
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at);
      CREATE INDEX IF NOT EXISTS idx_expenses_owner_created_at ON expenses(owner_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_expenses_created_at ON expenses(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_share_participant_created ON expense_share(participant_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_share_expense ON expense_share(expense_id);
      CREATE INDEX IF NOT EXISTS idx_share_owed_to ON expense_share(owed_to_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
    `);

    logger.info('Database tables created successfully');
  } catch (error) {
    logger.error('Error creating tables:', error);
    throw error;
  }
};

const insertSampleData = async () => {
  try {
    // Check if sample data already exists
    const userCount = await db.query('SELECT COUNT(*) FROM users');
    if (parseInt(userCount.rows[0].count) > 0) {
      logger.info('Sample data already exists, skipping...');
      return;
    }

    // Insert sample users
    const sampleUsers = [
      { id: '550e8400-e29b-41d4-a716-446655440001', name: 'John Doe', email: 'john@example.com', password_hash: '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5u.Ge' }, // password: password123
      { id: '550e8400-e29b-41d4-a716-446655440002', name: 'Jane Smith', email: 'jane@example.com', password_hash: '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5u.Ge' }, // password: password123
      { id: '550e8400-e29b-41d4-a716-446655440003', name: 'Bob Johnson', email: 'bob@example.com', password_hash: '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5u.Ge' }  // password: password123
    ];

    for (const user of sampleUsers) {
      await db.query(
        'INSERT INTO users (id, name, email, password_hash) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
        [user.id, user.name, user.email, user.password_hash]
      );
    }

    logger.info('Sample data inserted successfully');
  } catch (error) {
    logger.error('Error inserting sample data:', error);
    throw error;
  }
};

const runMigrations = async () => {
  try {
    logger.info('Starting database migration...');
    
    await createTables();
    await insertSampleData();
    
    logger.info('Database migration completed successfully');
    process.exit(0);
  } catch (error) {
    logger.error('Database migration failed:', error);
    process.exit(1);
  }
};

// Run migrations if this file is executed directly
if (require.main === module) {
  runMigrations();
}
