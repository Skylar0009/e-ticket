import fs from 'fs';
import pkg from 'pg';
const { Pool } = pkg;

const csvFile = 'attached_assets/final_dummy_echallan_data_pakistani_names 1_1751927881788.csv';

function parseDate(dateStr) {
  const [month, day, year] = dateStr.split('/');
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function parseDateTime(dateTimeStr) {
  const [datePart, timePart, period] = dateTimeStr.split(' ');
  const [month, day, year] = datePart.split('/');
  let [hour, minute, second] = timePart.split(':');
  
  if (period === 'PM' && hour !== '12') {
    hour = (parseInt(hour) + 12).toString();
  } else if (period === 'AM' && hour === '12') {
    hour = '00';
  }
  
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')} ${hour.padStart(2, '0')}:${minute}:${second}`;
}

async function importData() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  
  try {
    // Read the entire CSV file first
    const csvData = fs.readFileSync(csvFile, 'utf8');
    const lines = csvData.trim().split('\n');
    const headers = lines[0].split(',');
    
    console.log(`Found ${lines.length - 1} records to import`);
    
    const client = await pool.connect();
    
    try {
      // Clear existing data
      await client.query('DELETE FROM challans');
      console.log('Cleared existing data');
      
      // Process records in batches
      const batchSize = 100;
      let imported = 0;
      
      for (let i = 1; i < lines.length; i += batchSize) {
        const batch = lines.slice(i, i + batchSize);
        
        for (const line of batch) {
          // Parse CSV line (simple approach)
          const values = line.split(',').map(val => val.replace(/"/g, '').trim());
          
          if (values.length >= 12) {
            try {
              const dueDate = parseDate(values[4]);
              const offenseTime = parseDateTime(values[5]);
              const paid = values[11].toLowerCase() === 'yes';
              
              await client.query(`
                INSERT INTO challans (
                  challan_no, vehicle_number, penalty, due_date,
                  offense_time, violation_type, place_of_violation,
                  owner, make, year, paid
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
              `, [
                values[1], // Challan No
                values[2], // Vehicle Number
                parseInt(values[3]), // Penalty
                dueDate,
                offenseTime,
                values[6], // Violation Type
                values[7], // Place of Violation
                values[8], // Owner
                values[9], // Make
                values[10], // Year
                paid
              ]);
              
              imported++;
            } catch (error) {
              console.error(`Error importing row ${i}: ${error.message}`);
            }
          }
        }
        
        console.log(`Imported ${imported} records...`);
      }
      
      console.log(`Successfully imported ${imported} challans`);
      
      // Verify count
      const countResult = await client.query('SELECT COUNT(*) FROM challans');
      console.log(`Total challans in database: ${countResult.rows[0].count}`);
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('Error importing data:', error);
  } finally {
    await pool.end();
  }
}

importData().catch(console.error);