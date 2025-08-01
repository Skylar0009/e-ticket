import { db } from "./db";
import { challans, vehicles } from "../shared/schema";
import { eq, and } from "drizzle-orm";

export interface VehicleVerificationResult {
  authorized: boolean;
  isOwner: boolean;
  isRegistered: boolean;
  message?: string;
  debug?: any;
}

/**
 * COMPREHENSIVE CNIC-BASED VEHICLE OWNERSHIP VERIFICATION
 * This function ensures bulletproof verification of vehicle ownership
 * Rule: User can access vehicle IF (registered in their account OR CNIC matches challan owner)
 */
export async function verifyVehicleAccess(
  userId: number,
  userCnic: string,
  vehicleNumber: string
): Promise<VehicleVerificationResult> {
  try {
    console.log(`🔍 CNIC VERIFICATION START for vehicle: ${vehicleNumber}`);
    console.log(`👤 User ID: ${userId}, User CNIC: ${userCnic}`);

    // Normalize vehicle number for comparison
    const normalizedVehicleNumber = vehicleNumber.trim().toUpperCase();

    // STEP 1: Check if user has this vehicle registered in their account
    const registeredVehicle = await db
      .select()
      .from(vehicles)
      .where(and(
        eq(vehicles.userId, userId),
        eq(vehicles.registrationNumber, normalizedVehicleNumber)
      ))
      .limit(1);

    const isRegistered = registeredVehicle.length > 0;
    console.log(`📋 Vehicle registration check: ${isRegistered ? 'REGISTERED' : 'NOT REGISTERED'}`);

    // STEP 2: Get ALL challans for this vehicle to check CNIC ownership
    const vehicleChallans = await db
      .select()
      .from(challans)
      .where(eq(challans.vehicleNumber, normalizedVehicleNumber));

    console.log(`📊 Found ${vehicleChallans.length} challans for vehicle ${normalizedVehicleNumber}`);

    // If no challans exist for this vehicle
    if (vehicleChallans.length === 0) {
      console.log(`❌ No challans found for vehicle ${normalizedVehicleNumber}`);
      return {
        authorized: isRegistered, // Only allow if registered
        isOwner: isRegistered,
        isRegistered,
        message: isRegistered ? "Vehicle is registered but no challans found" : "Vehicle not found in system",
        debug: { reason: "no_challans", isRegistered }
      };
    }

    // STEP 3: Check CNIC ownership through challans
    // Get the CNIC from the first challan (all challans for same vehicle should have same owner CNIC)
    const challanOwnerCnic = vehicleChallans[0].cnic;
    const isCnicOwner = challanOwnerCnic === userCnic;
    
    console.log(`🔐 CNIC Ownership Check:`);
    console.log(`   Challan Owner CNIC: ${challanOwnerCnic}`);
    console.log(`   User CNIC: ${userCnic}`);
    console.log(`   CNIC Match: ${isCnicOwner ? 'YES ✅' : 'NO ❌'}`);

    // STEP 4: Determine final authorization
    // User is authorized if EITHER registered OR CNIC matches
    const isAuthorized = isRegistered || isCnicOwner;
    const isOwner = isCnicOwner; // True ownership is determined by CNIC match

    console.log(`🎯 FINAL DECISION:`);
    console.log(`   Registered: ${isRegistered}`);
    console.log(`   CNIC Owner: ${isCnicOwner}`);
    console.log(`   AUTHORIZED: ${isAuthorized ? 'YES ✅' : 'NO ❌'}`);

    if (!isAuthorized) {
      console.log(`🚫 ACCESS DENIED for vehicle ${normalizedVehicleNumber}`);
      return {
        authorized: false,
        isOwner: false,
        isRegistered,
        message: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential.",
        debug: { 
          reason: "access_denied", 
          userCnic, 
          challanOwnerCnic, 
          isRegistered, 
          isCnicOwner 
        }
      };
    }

    console.log(`✅ ACCESS GRANTED for vehicle ${normalizedVehicleNumber}`);
    return {
      authorized: true,
      isOwner,
      isRegistered,
      message: isRegistered 
        ? "Vehicle is registered under your account"
        : "Vehicle ownership verified through CNIC",
      debug: { 
        reason: "access_granted", 
        userCnic, 
        challanOwnerCnic, 
        isRegistered, 
        isCnicOwner,
        challanCount: vehicleChallans.length
      }
    };

  } catch (error) {
    console.error(`❌ CNIC VERIFICATION ERROR for vehicle ${vehicleNumber}:`, error);
    return {
      authorized: false,
      isOwner: false,
      isRegistered: false,
      message: "Error verifying vehicle ownership",
      debug: { reason: "error", error: String(error) }
    };
  }
}

/**
 * Check if a vehicle number exists in the challans database
 */
export async function checkVehicleExists(vehicleNumber: string): Promise<boolean> {
  try {
    const results = await db
      .select()
      .from(challans)
      .where(eq(challans.vehicleNumber, vehicleNumber))
      .limit(1);
    
    return results.length > 0;
  } catch (error) {
    console.error("Error checking vehicle existence:", error);
    return false;
  }
}

/**
 * Get vehicle owner CNIC from challans
 */
export async function getVehicleOwnerCnic(vehicleNumber: string): Promise<string | null> {
  try {
    const results = await db
      .select({ cnic: challans.cnic })
      .from(challans)
      .where(eq(challans.vehicleNumber, vehicleNumber))
      .limit(1);
    
    return results.length > 0 ? results[0].cnic : null;
  } catch (error) {
    console.error("Error getting vehicle owner CNIC:", error);
    return null;
  }
}