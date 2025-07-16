-- Create temporary table for CSV import
CREATE TEMP TABLE temp_challans (
    no INTEGER,
    challan_no TEXT,
    vehicle_number TEXT,
    penalty INTEGER,
    due_date TEXT,
    offense_time TEXT,
    violation_type TEXT,
    place_of_violation TEXT,
    owner TEXT,
    make TEXT,
    year INTEGER,
    paid TEXT
);

-- Copy data from CSV (we'll do this programmatically)
-- \copy temp_challans FROM 'attached_assets/final_dummy_echallan_data_pakistani_names 1_1751927881788.csv' WITH CSV HEADER;

-- Clear existing data
DELETE FROM challans;

-- Insert data with proper transformations
INSERT INTO challans (
    challan_no, vehicle_number, penalty, due_date, 
    offense_time, violation_type, place_of_violation, 
    owner, make, year, paid
)
SELECT 
    challan_no,
    vehicle_number,
    penalty,
    due_date,
    offense_time,
    violation_type,
    place_of_violation,
    owner,
    make,
    year::text,
    CASE WHEN LOWER(paid) = 'yes' THEN true ELSE false END
FROM temp_challans;

-- Show count
SELECT COUNT(*) as total_challans FROM challans;