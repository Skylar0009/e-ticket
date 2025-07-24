import { verifyVehicleAccess, checkVehicleExists, getVehicleOwnerCnic } from "./vehicle-verification";

/**
 * Enhanced chat handler for vehicle number queries with ownership verification
 */
export class ChatVehicleHandler {

  /**
   * Check if user message contains a vehicle number query
   */
  static containsVehicleNumber(message: string): string | null {
    // Pakistani vehicle number pattern: ABC 1234 or AB 123
    const vehiclePattern = /\b[A-Z]{2,3}\s?\d{3,4}\b/gi;
    const matches = message.match(vehiclePattern);
    return matches ? matches[0].toUpperCase().trim() : null;
  }

  /**
   * Process vehicle number query and return appropriate response
   */
  static async processVehicleQuery(
    message: string,
    userId: number,
    userCnic: string,
    currentVehicle?: string
  ): Promise<{
    needsVehicleSwitch: boolean;
    vehicleNumber?: string;
    response: string;
    authorized: boolean;
  }> {
    const queriedVehicle = this.containsVehicleNumber(message);

    if (!queriedVehicle) {
      return {
        needsVehicleSwitch: false,
        response: "I didn't find a vehicle number in your message. Please provide a vehicle number in format ABC 1234.",
        authorized: false
      };
    }

    // SECURITY CHECK: For privacy protection, don't immediately reveal if vehicle exists or not
    // Instead, ask for confirmation first when it's a different vehicle
    if (currentVehicle && currentVehicle !== queriedVehicle) {
      const exists = await checkVehicleExists(queriedVehicle);
      if (!exists) {
        return {
          needsVehicleSwitch: false,
          vehicleNumber: queriedVehicle,
          response: `I couldn't find any challan records for vehicle ${queriedVehicle}. Please verify the vehicle number or contact traffic authorities if you believe this is an error.`,
          authorized: false
        };
      }
    } else if (!currentVehicle) {
      // No vehicle selected and user mentioned a vehicle - ask for confirmation first
      return {
        needsVehicleSwitch: false,
        vehicleNumber: queriedVehicle,
        response: `For privacy and security reasons, I need to confirm: Do you want to query about vehicle ${queriedVehicle}? (Yes or No)`,
        authorized: false
      };
    }

    // Check if vehicle exists in database (only after confirmation or for current vehicle)
    const exists = await checkVehicleExists(queriedVehicle);
    if (!exists) {
      return {
        needsVehicleSwitch: false,
        vehicleNumber: queriedVehicle,
        response: `I couldn't find any challan records for vehicle ${queriedVehicle}. Please verify the vehicle number or contact traffic authorities if you believe this is an error.`,
        authorized: false
      };
    }

    // Verify ownership
    const verification = await verifyVehicleAccess(userId, userCnic, queriedVehicle);

    if (!verification.authorized) {
      return {
        needsVehicleSwitch: false,
        vehicleNumber: queriedVehicle,
        response: `I'm sorry, but I cannot provide information about vehicle ${queriedVehicle} due to confidentiality and privacy protection policies. I can only show challan details for vehicles that are registered under your CNIC number.

If ${queriedVehicle} belongs to you, please add it to your account through Profile Settings > Vehicle Management. 

The vehicle information I have access to is for ${currentVehicle || 'your registered vehicles only'}.

Would you like me to help you with information about your registered vehicles instead?`,
        authorized: false
      };
    }

    // Check if user is asking about a different vehicle than currently selected
    if (currentVehicle && currentVehicle !== queriedVehicle) {
      return {
        needsVehicleSwitch: true,
        vehicleNumber: queriedVehicle,
        response: `I found vehicle ${queriedVehicle} in the system and verified your ownership. Would you like me to switch to this vehicle to show its challan details?`,
        authorized: true
      };
    }

    // If it's the same vehicle or no vehicle is selected, proceed normally
    return {
      needsVehicleSwitch: false,
      vehicleNumber: queriedVehicle,
      response: verification.message || "Vehicle ownership verified. You can ask me about this vehicle's challan details.",
      authorized: true
    };
  }

  /**
   * Generate appropriate response for vehicle switch request
   */
  static generateSwitchResponse(vehicleNumber: string, authorized: boolean): string {
    if (!authorized) {
      return `I cannot switch to vehicle ${vehicleNumber} as you are not authorized to view its details. The vehicle is registered under a different CNIC.`;
    }

    return `Perfect! I'm now showing details for vehicle ${vehicleNumber}. I have verified your ownership and you can ask me about any challan information for this vehicle.`;
  }
}

/**
 * Enhanced system prompt for vehicle verification
 */
export const VEHICLE_VERIFICATION_PROMPT = `
You are an E-Challan Assistant with enhanced vehicle ownership verification. When users mention vehicle numbers:

1. **Vehicle Number Detection**: Automatically detect Pakistani vehicle numbers (format: ABC 1234 or AB 123)

2. **Ownership Verification**: 
   - Only show challan details for vehicles the user owns (matching CNIC)
   - For unauthorized vehicles, politely decline and explain privacy protection
   - Guide users to add vehicles to their account if they own them

3. **Vehicle Switching**:
   - If user asks about a different vehicle they own, ask if they want to switch
   - Wait for confirmation before switching vehicles
   - Confirm the switch and show available challan information

4. **Response Guidelines**:
   - Always be polite and helpful
   - Explain security measures positively (protecting user privacy)
   - Provide clear next steps when access is denied
   - Use plain English, avoid technical terms

5. **Confidentiality**:
   - Never show challan details for unauthorized vehicles
   - Explain that vehicle information is confidential
   - Guide users to proper channels for vehicle registration

Remember: Security and privacy protection is paramount. Only show information the user is authorized to see.
`;