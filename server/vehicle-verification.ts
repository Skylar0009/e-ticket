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
  vehicleNumber: string,
  challanNumber?: string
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

    // STEP 3.5: Additional challan number verification if provided
    let isChallanValid = true;
    if (challanNumber) {
      const specificChallan = vehicleChallans.find(c => c.challanNo === challanNumber);
      isChallanValid = !!specificChallan;
      
      console.log(`🔍 Challan Number Verification:`);
      console.log(`   Requested Challan: ${challanNumber}`);
      console.log(`   Challan Exists for Vehicle: ${isChallanValid ? 'YES ✅' : 'NO ❌'}`);
      
      if (!isChallanValid) {
        console.log(`🚫 CHALLAN NUMBER MISMATCH - Challan ${challanNumber} not found for vehicle ${normalizedVehicleNumber}`);
        return {
          authorized: false,
          isOwner: false,
          isRegistered,
          message: "Due to privacy and security policies I cannot display challan information for the specified vehicle or challan number, because it's confidential.",
          debug: { 
            reason: "challan_not_found", 
            userCnic, 
            challanOwnerCnic, 
            requestedChallan: challanNumber,
            isRegistered, 
            isCnicOwner: false
          }
        };
      }
    }

    // STEP 4: Determine final authorization
    // User is authorized if EITHER registered OR CNIC matches AND challan is valid
    const isAuthorized = (isRegistered || isCnicOwner) && isChallanValid;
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
        challanCount: vehicleChallans.length,
        challanNumber: challanNumber || null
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
 * Verify challan number belongs to specific vehicle and user
 */
export async function verifyChallanAccess(
  userCnic: string,
  vehicleNumber: string,
  challanNumber: string
): Promise<VehicleVerificationResult> {
  try {
    console.log(`🔍 CHALLAN VERIFICATION START for challan: ${challanNumber}, vehicle: ${vehicleNumber}`);
    console.log(`👤 User CNIC: ${userCnic}`);

    // Normalize inputs
    const normalizedVehicleNumber = vehicleNumber.trim().toUpperCase();
    const normalizedChallanNumber = challanNumber.trim();

    // Get specific challan by challan number and vehicle number
    const specificChallan = await db
      .select()
      .from(challans)
      .where(and(
        eq(challans.challanNo, normalizedChallanNumber),
        eq(challans.vehicleNumber, normalizedVehicleNumber)
      ))
      .limit(1);

    if (specificChallan.length === 0) {
      console.log(`❌ Challan ${normalizedChallanNumber} not found for vehicle ${normalizedVehicleNumber}`);
      return {
        authorized: false,
        isOwner: false,
        isRegistered: false,
        message: "Due to privacy and security policies I cannot display challan information for the specified vehicle or challan number, because it's confidential.",
        debug: { 
          reason: "challan_vehicle_mismatch", 
          userCnic, 
          requestedChallan: normalizedChallanNumber,
          requestedVehicle: normalizedVehicleNumber
        }
      };
    }

    const challan = specificChallan[0];
    const isCnicOwner = challan.cnic === userCnic;

    console.log(`🔐 Challan-Specific CNIC Check:`);
    console.log(`   Challan Owner CNIC: ${challan.cnic}`);
    console.log(`   User CNIC: ${userCnic}`);
    console.log(`   CNIC Match: ${isCnicOwner ? 'YES ✅' : 'NO ❌'}`);

    if (!isCnicOwner) {
      console.log(`🚫 ACCESS DENIED - User does not own challan ${normalizedChallanNumber}`);
      return {
        authorized: false,
        isOwner: false,
        isRegistered: false,
        message: "Due to privacy and security policies I cannot display challan information for the specified vehicle or challan number, because it's confidential.",
        debug: { 
          reason: "challan_cnic_mismatch", 
          userCnic, 
          challanOwnerCnic: challan.cnic,
          requestedChallan: normalizedChallanNumber,
          requestedVehicle: normalizedVehicleNumber
        }
      };
    }

    console.log(`✅ CHALLAN ACCESS GRANTED for challan ${normalizedChallanNumber}`);
    return {
      authorized: true,
      isOwner: true,
      isRegistered: true, // If they own the challan, consider it "registered"
      message: "Challan ownership verified through CNIC",
      debug: { 
        reason: "challan_access_granted", 
        userCnic, 
        challanOwnerCnic: challan.cnic,
        requestedChallan: normalizedChallanNumber,
        requestedVehicle: normalizedVehicleNumber
      }
    };

  } catch (error) {
    console.error(`❌ CHALLAN VERIFICATION ERROR for challan ${challanNumber}:`, error);
    return {
      authorized: false,
      isOwner: false,
      isRegistered: false,
      message: "Error verifying challan access",
      debug: { reason: "error", error: String(error) }
    };
  }
}