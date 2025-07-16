import fs from 'fs';
import csvParser from 'csv-parser';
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
  const client = await pool.connect();
  
  try {
    // Clear existing data
    await client.query('DELETE FROM challans');
    console.log('Cleared existing data');
    
    const results = [];
    
    // Read CSV file
    const stream = fs.createReadStream(csvFile)
      .pipe(csvParser());
    
    for await (const row of stream) {
      try {
        const dueDate = parseDate(row['Due Date']);
        const offenseTime = parseDateTime(row['Offense Time']);
        const paid = row['Paid'].toLowerCase() === 'yes';
        
        const result = await client.query(`
          INSERT INTO challans (
            challan_no, vehicle_number, penalty, due_date,
            offense_time, violation_type, place_of_violation,
            owner, make, year, paid
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          RETURNING id
        `, [
          row['Challan No'],
          row['Vechile Number'], // Note: typo in CSV header
          parseInt(row['Penalty']),
          dueDate,
          offenseTime,
          row['Violation Type'],
          row['Place of Violation'],
          row['Owner'],
          row['Make'],
          row['Year'],
          paid
        ]);
        
        results.push(result.rows[0]);
        if (results.length % 100 === 0) {
          console.log(`Imported ${results.length} records...`);
        }
      } catch (error) {
        console.error(`Error importing row ${row['No']}: ${error.message}`);
      }
    }
    
    console.log(`Successfully imported ${results.length} challans`);
    
    // Verify count
    const countResult = await client.query('SELECT COUNT(*) FROM challans');
    console.log(`Total challans in database: ${countResult.rows[0].count}`);
    
  } catch (error) {
    console.error('Error importing data:', error);
  } finally {
    client.release();
    await pool.end();
  }
}

importData().catch(console.error);