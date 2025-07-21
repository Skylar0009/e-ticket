#!/usr/bin/env python3
import csv
import os
from datetime import datetime
import psycopg2
from psycopg2.extras import RealDictCursor

# Database connection
DATABASE_URL = os.environ.get('DATABASE_URL')
if not DATABASE_URL:
    raise ValueError("DATABASE_URL environment variable is required")

def parse_datetime(date_str):
    """Parse datetime string in format MM/DD/YYYY HH:MM:SS AM/PM"""
    try:
        return datetime.strptime(date_str, '%m/%d/%Y %I:%M:%S %p')
    except:
        return datetime.strptime(date_str, '%m/%d/%Y')

def parse_date(date_str):
    """Parse date string in format MM/DD/YYYY"""
    try:
        return datetime.strptime(date_str, '%m/%d/%Y').date()
    except:
        return None

def import_csv_data():
    conn = psycopg2.connect(DATABASE_URL)
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    # Clear existing data
    cur.execute("DELETE FROM challans")
    
    # Read CSV and import data
    with open('attached_assets/final_dummy_echallan_data_pakistani_names 1_1751927881788.csv', 'r', encoding='utf-8') as file:
        reader = csv.DictReader(file)
        
        for row in reader:
            try:
                # Parse the data
                challan_number = row['Challan No']
                vehicle_number = row['Vechile Number']  # Note: typo in CSV header
                penalty = int(row['Penalty'])
                due_date = parse_date(row['Due Date'])
                offense_time = parse_datetime(row['Offense Time'])
                violation_type = row['Violation Type']
                place_of_violation = row['Place of Violation']
                owner = row['Owner']
                make = row['Make']
                year = int(row['Year'])
                paid = row['Paid'].lower() == 'yes'
                
                # Insert into database
                cur.execute("""
                    INSERT INTO challans (
                        challan_no, vehicle_number, penalty, due_date, 
                        offense_time, violation_type, place_of_violation, 
                        owner, make, year, paid
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """, (
                    challan_number, vehicle_number, penalty, str(due_date),
                    str(offense_time), violation_type, place_of_violation,
                    owner, make, str(year), paid
                ))
                
            except Exception as e:
                print(f"Error processing row {row.get('No', 'unknown')}: {e}")
                continue
    
    conn.commit()
    
    # Get count
    cur.execute("SELECT COUNT(*) FROM challans")
    result = cur.fetchone()
    count = result[0] if result else 0
    print(f"Successfully imported {count} challans")
    
    cur.close()
    conn.close()

if __name__ == "__main__":
    import_csv_data()