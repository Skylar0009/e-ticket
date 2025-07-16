
import { Client } from 'pg';
import { readFileSync } from 'fs';

async function initializeSystemPrompts() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || 'postgresql://echallan_user:echallan_password@localhost:5432/echallan_db'
  });

  try {
    await client.connect();
    console.log('Connected to database');

    // Create system_prompts table if it doesn't exist
    await client.query(`
      CREATE TABLE IF NOT EXISTS "system_prompts" (
        "id" serial PRIMARY KEY NOT NULL,
        "prompt" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );
    `);

    // Check if we have any system prompts
    const result = await client.query('SELECT COUNT(*) FROM system_prompts');
    const count = parseInt(result.rows[0].count);

    if (count === 0) {
      // Read the default prompt from the JSON file
      let defaultPrompt = '';
      try {
        const promptData = JSON.parse(readFileSync('./server/prompt.json', 'utf8'));
        defaultPrompt = promptData.systemPrompt;
      } catch (error) {
        console.log('Could not read prompt.json, using basic default');
        defaultPrompt = 'You are a friendly and professional assistant helping drivers understand their traffic fines in Punjab, Pakistan.';
      }

      // Insert the default prompt
      await client.query(
        'INSERT INTO system_prompts (prompt, created_at, updated_at) VALUES ($1, now(), now())',
        [defaultPrompt]
      );
      console.log('Default system prompt inserted');
    } else {
      console.log(`Found ${count} existing system prompts`);
    }

  } catch (error) {
    console.error('Error initializing system prompts:', error);
  } finally {
    await client.end();
  }
}

initializeSystemPrompts();
