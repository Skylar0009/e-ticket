
#!/usr/bin/env python3
import os
import psycopg2

DATABASE_URL = os.environ.get('DATABASE_URL')
if not DATABASE_URL:
    print("❌ DATABASE_URL environment variable is required")
    exit(1)

def check_dispute_status():
    try:
        conn = psycopg2.connect(DATABASE_URL)
        cur = conn.cursor()
        
        # Check the current dispute status for vehicle RVF 0108
        cur.execute("""
            SELECT id, challan_no, vehicle_number, dispute_raised, dispute_date, dispute_status
            FROM challans 
            WHERE vehicle_number = %s
        """, ('RVF 0108',))
        
        results = cur.fetchall()
        
        print("🔍 Current dispute status for RVF 0108:")
        print("=" * 80)
        for row in results:
            print(f"ID: {row[0]}")
            print(f"Challan No: {row[1]}")
            print(f"Vehicle: {row[2]}")
            print(f"Dispute Raised: {row[3]}")
            print(f"Dispute Date: {row[4]}")
            print(f"Dispute Status: {row[5]}")
            print("-" * 40)
        
        cur.close()
        conn.close()
        
    except Exception as e:
        print(f"❌ Error checking dispute status: {e}")

if __name__ == "__main__":
    check_dispute_status()
