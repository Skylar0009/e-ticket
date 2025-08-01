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

/**
 * Verify challan number belongs to user's registered vehicles
 */
export async function verifyChallanAccess(
  userId: number,
  userCnic: string,
  challanNo: string
): Promise<VehicleVerificationResult> {
  try {
    console.log(`🔍 CHALLAN VERIFICATION START for challan: ${challanNo}`);
    console.log(`👤 User ID: ${userId}, User CNIC: ${userCnic}`);

    // STEP 1: Find the challan and its associated vehicle
    const challanResult = await db
      .select()
      .from(challans)
      .where(eq(challans.challanNo, challanNo))
      .limit(1);

    if (challanResult.length === 0) {
      console.log(`❌ Challan ${challanNo} not found in database`);
      return {
        authorized: false,
        isOwner: false,
        isRegistered: false,
        message: "Due to privacy and security policies I cannot display challan information for the specified challan number, because it's confidential.",
        debug: { reason: "challan_not_found", challanNo }
      };
    }

    const challan = challanResult[0];
    const vehicleNumber = challan.vehicleNumber;
    const challanOwnerCnic = challan.cnic;

    console.log(`📋 Challan found: ${challanNo} for vehicle ${vehicleNumber}, owner CNIC: ${challanOwnerCnic}`);

    // STEP 2: Check CNIC ownership
    const isCnicOwner = challanOwnerCnic === userCnic;
    console.log(`🔐 CNIC Match: ${isCnicOwner ? 'YES ✅' : 'NO ❌'}`);

    if (!isCnicOwner) {
      console.log(`🚫 ACCESS DENIED - User does not own challan ${challanNo} by CNIC`);
      return {
        authorized: false,
        isOwner: false,
        isRegistered: false,
        message: "Due to privacy and security policies I cannot display challan information for the specified challan number, because it's confidential.",
        debug: { reason: "cnic_mismatch", userCnic, challanOwnerCnic, challanNo }
      };
    }

    // STEP 3: Check if vehicle is in user's registered list
    const registeredVehicle = await db
      .select()
      .from(vehicles)
      .where(and(
        eq(vehicles.userId, userId),
        eq(vehicles.registrationNumber, vehicleNumber)
      ))
      .limit(1);

    const isRegistered = registeredVehicle.length > 0;
    console.log(`📋 Vehicle registration check: ${isRegistered ? 'REGISTERED' : 'NOT REGISTERED'}`);

    if (!isRegistered) {
      console.log(`🚫 ACCESS DENIED - Vehicle ${vehicleNumber} for challan ${challanNo} not in user's registered list`);
      return {
        authorized: false,
        isOwner: true,
        isRegistered: false,
        message: "I can only provide challan information for vehicles that are registered in your account. If you own this vehicle, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle.",
        debug: { reason: "not_in_list", vehicleNumber, challanNo, userCnic, challanOwnerCnic }
      };
    }

    console.log(`✅ ACCESS GRANTED for challan ${challanNo}`);
    return {
      authorized: true,
      isOwner: true,
      isRegistered: true,
      message: "Challan found and access granted",
      debug: { reason: "access_granted", vehicleNumber, challanNo, userCnic, challanOwnerCnic }
    };

  } catch (error) {
    console.error(`❌ CHALLAN VERIFICATION ERROR for challan ${challanNo}:`, error);
    return {
      authorized: false,
      isOwner: false,
      isRegistered: false,
      message: "Error verifying challan access",
      debug: { reason: "error", error: String(error) }
    };
  }
}