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
    // Get current count
    const countResult = await client.query('SELECT COUNT(*) FROM challans');
    const currentCount = parseInt(countResult.rows[0].count);
    console.log(`Current count: ${currentCount}`);
    
    if (currentCount > 0) {
      console.log('Data already exists, skipping import');
      return;
    }
    
    // Use batch inserts for better performance
    const batchSize = 50;
    const batch = [];
    let totalImported = 0;
    
    return new Promise((resolve, reject) => {
      const stream = fs.createReadStream(csvFile)
        .pipe(csvParser())
        .on('data', (row) => {
          try {
            const dueDate = parseDate(row['Due Date']);
            const offenseTime = parseDateTime(row['Offense Time']);
            const paid = row['Paid'].toLowerCase() === 'yes';
            
            batch.push([
              row['Challan No'],
              row['Vechile Number'],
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
            
            if (batch.length >= batchSize) {
              stream.pause();
              insertBatch(client, batch.splice(0, batchSize))
                .then(() => {
                  totalImported += batchSize;
                  console.log(`Imported ${totalImported} records...`);
                  stream.resume();
                })
                .catch(reject);
            }
          } catch (error) {
            console.error(`Error processing row ${row['No']}: ${error.message}`);
          }
        })
        .on('end', async () => {
          // Insert remaining batch
          if (batch.length > 0) {
            await insertBatch(client, batch);
            totalImported += batch.length;
          }
          
          console.log(`Successfully imported ${totalImported} challans`);
          
          // Verify count
          const finalCount = await client.query('SELECT COUNT(*) FROM challans');
          console.log(`Total challans in database: ${finalCount.rows[0].count}`);
          
          resolve();
        })
        .on('error', reject);
    });
    
  } catch (error) {
    console.error('Error importing data:', error);
  } finally {
    client.release();
    await pool.end();
  }
}

async function insertBatch(client, batch) {
  const query = `
    INSERT INTO challans (
      challan_no, vehicle_number, penalty, due_date,
      offense_time, violation_type, place_of_violation,
      owner, make, year, paid
    ) VALUES ${batch.map((_, i) => `($${i * 11 + 1}, $${i * 11 + 2}, $${i * 11 + 3}, $${i * 11 + 4}, $${i * 11 + 5}, $${i * 11 + 6}, $${i * 11 + 7}, $${i * 11 + 8}, $${i * 11 + 9}, $${i * 11 + 10}, $${i * 11 + 11})`).join(', ')}
  `;
  
  const values = batch.flat();
  await client.query(query, values);
}

importData().catch(console.error);