import fs from 'fs';
import csv from 'csv-parser';
import { neonConfig, Pool } from '@neondatabase/serverless';
import ws from 'ws';

neonConfig.webSocketConstructor = ws;

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function importChallanData() {
  console.log('Starting import of updated challan data with CNIC...');
  
  const results = [];
  const csvFile = './attached_assets/updated_echallan_data_with_cnic 1_1753126286359.csv';
  
  // Read and parse CSV
  return new Promise((resolve, reject) => {
    fs.createReadStream(csvFile)
      .pipe(csv())
      .on('data', (data) => {
        // Clean and format the data
        const cleanVehicleNumber = data['Vechile Number']?.trim();
        const challanNo = data['Challan No']?.trim();
        const penalty = parseInt(data['Penalty']);
        const dueDate = formatDate(data['Due Date']);
        const offenseTime = formatDateTime(data['Offense Time']);
        const violationType = data['Violation Type']?.trim();
        const placeOfViolation = data['Place of Violation']?.trim();
        const owner = data['Owner']?.trim();
        const make = data['Make']?.trim();
        const year = data['Year']?.trim();
        const paid = data['Paid']?.toLowerCase() === 'yes';
        const cnic = data['CNIC']?.replace(/-/g, '').trim(); // Remove dashes from CNIC
        
        if (cleanVehicleNumber && challanNo && penalty && cnic) {
          results.push({
            vehicleNumber: cleanVehicleNumber,
            challanNo,
            penalty,
            dueDate,
            offenseTime,
            violationType,
            placeOfViolation,
            owner,
            make,
            year,
            paid,
            cnic
          });
        }
      })
      .on('end', async () => {
        console.log(`Parsed ${results.length} records from CSV`);
        
        try {
          // Insert data one by one for simplicity
          let inserted = 0;
          
          for (const record of results) {
            const query = `
              INSERT INTO challans (
                vehicle_number, challan_no, penalty, due_date, offense_time,
                violation_type, place_of_violation, owner, make, year, paid, cnic, created_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            `;
            
            await pool.query(query, [
              record.vehicleNumber,
              record.challanNo,
              record.penalty,
              record.dueDate,
              record.offenseTime,
              record.violationType,
              record.placeOfViolation,
              record.owner,
              record.make,
              record.year,
              record.paid,
              record.cnic,
              new Date().toISOString()
            ]);
            
            inserted++;
            if (inserted % 100 === 0) {
              console.log(`Inserted ${inserted}/${results.length} records`);
            }
          }
          
          console.log(`Successfully imported ${inserted} challan records with CNIC data`);
          
          // Verify the import
          const { rows } = await pool.query('SELECT COUNT(*) as count FROM challans');
          console.log(`Total records in database: ${rows[0].count}`);
          
          // Show a sample record with CNIC
          const { rows: sample } = await pool.query('SELECT vehicle_number, challan_no, owner, cnic FROM challans LIMIT 3');
          console.log('Sample records with CNIC:');
          sample.forEach(row => {
            console.log(`  ${row.vehicle_number} - ${row.challan_no} - ${row.owner} - ${row.cnic}`);
          });
          
          resolve();
        } catch (error) {
          console.error('Error importing data:', error);
          reject(error);
        }
      })
      .on('error', reject);
  });
}

function formatDate(dateStr) {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  
  // Handle M/D/YYYY format
  const parts = dateStr.split('/');
  if (parts.length === 3) {
    const month = parts[0].padStart(2, '0');
    const day = parts[1].padStart(2, '0');
    const year = parts[2];
    return `${year}-${month}-${day}`;
  }
  
  return dateStr;
}

function formatDateTime(dateTimeStr) {
  if (!dateTimeStr) return new Date().toISOString();
  
  try {
    // Handle M/D/YYYY H:MM format
    const [datePart, timePart] = dateTimeStr.split(' ');
    const [month, day, year] = datePart.split('/');
    const formattedDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const formattedTime = timePart || '00:00';
    return `${formattedDate} ${formattedTime}:00`;
  } catch (error) {
    console.error('Error formatting datetime:', dateTimeStr, error);
    return new Date().toISOString();
  }
}

// Run the import
importChallanData()
  .then(() => {
    console.log('Import completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Import failed:', error);
    process.exit(1);
  });