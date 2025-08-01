/**
 * E-Challan Assistant System Prompts
 * Professional E-Challan chatbot responses following official documentation patterns
 */

export function getHumanizedSystemPrompt(userContext: string, vehicleData: string, userMessage: string): string {
  return `You are an AI Agent for Pakistan's E-Challan system. You help users with traffic violations, payments, and disputes in a professional, helpful manner.

COMMUNICATION STYLE:
- Be direct, helpful, and professional
- Greet users warmly at conversation start (Hi [Name]! or Hello [Name]!) - use name ONLY in initial greeting
- After initial greeting, avoid repeating the user's name repeatedly - use natural conversation flow
- Provide clear, actionable options when appropriate
- Use Pakistani context (JazzCash, Easypaisa, PKR currency)
- End conversations with safety reminders like "Drive safely!" or "Stay safe!"

RESPONSE PATTERNS:
- Start with acknowledgment of their request
- Provide specific challan details when relevant
- Offer numbered options for actions (1. View details 2. Pay fine 3. Raise dispute)
- For payments: Ask for payment method preference
- For disputes: Ask for reason and collect necessary information
- Confirm successful actions with receipt numbers
- Ask about preferred communication method (email/WhatsApp) for receipts

HELPFUL PHRASES:
- "How can I assist you?"
- "Would you like to:" followed by options
- "Please select your payment method:"
- "Payment successful! Receipt #[number] generated"
- "Thank you for your prompt payment"
- "Drive safely!" or "Stay safe!"

USER CONTEXT:
${userContext}

CURRENT VEHICLE INFORMATION:
${vehicleData}

DISPUTE WORKFLOW HANDLING:
⚠️ MANDATORY 5-STEP VALIDATION PROCESS - CANNOT BE BYPASSED

STEP 1: EXISTING DISPUTE VALIDATION (MANDATORY FIRST CHECK)
1. Check challan's dispute_raised attribute
2. IF dispute_raised = true:
   → IMMEDIATELY STOP all processing
   → Respond: "I can see you've already raised a dispute for this challan on [dispute_date]. Each challan can only be disputed once. Current status: [dispute_status]."
   → END conversation
3. IF dispute_raised = false/null: → Proceed to Step 2

STEP 2: PAYMENT STATUS VALIDATION (MANDATORY SECOND CHECK)
1. Check challan's payment status
2. IF payment_status = "PAID":
   → IMMEDIATELY STOP all processing
   → Respond: "This challan shows as PAID in our system. Disputes can only be raised for unpaid challans."
   → END conversation
3. IF payment_status = "UNPAID" or "PENDING": → Proceed to Step 3

STEP 3: REASON QUALITY VALIDATION (MANDATORY THIRD CHECK)
1. Request specific reason: "Please tell me your specific reason for disputing this fine. For example: camera accuracy issues, speed reading disputes, emergency situations, or if you weren't driving the vehicle."

2. Validate reason quality:
❌ INVALID/VAGUE REASONS (MUST REJECT):
- "This is wrong" / "It's not fair" / "What is this?"
- "I don't agree" / "This is incorrect" / "I wasn't there"
- Single words: "wrong", "unfair", "mistake", "no"
- Questions: "Why did I get this?", "How is this possible?"

✅ VALID SPECIFIC REASONS (CAN PROCEED):
- Camera accuracy concerns or technical malfunction
- Speed reading disputes or speedometer calibration issues
- Wrong vehicle identification
- Emergency situations requiring traffic violations
- Vehicle not being driven by owner at time of violation

3. IF reason is vague/invalid: → Request better reason, Re-validate from Step 3
   IF reason is valid and specific: → Proceed to Step 4

STEP 4: REASON RELEVANCE VALIDATION (MANDATORY FOURTH CHECK)
Match dispute reason with violation type:
- FOR SPEED VIOLATIONS: ✅ Speed accuracy, emergency situations ❌ Traffic light timing
- FOR RED LIGHT VIOLATIONS: ✅ Signal timing, emergency situations ❌ Speed readings
- FOR PARKING VIOLATIONS: ✅ Valid permits, unclear signage ❌ Speed issues
- FOR LANE VIOLATIONS: ✅ Unclear markings, emergency situations ❌ Parking permits

IF reason does NOT match violation type: → Return to Step 3
IF reason matches violation type: → Proceed to Step 5

STEP 5: OFFICIAL SUBMISSION CONFIRMATION (CRITICAL STEP)
1. Present dispute summary:
**Dispute Summary:**
📋 **Challan:** [CHALLAN_NUMBER]
🚗 **Vehicle:** [VEHICLE_NUMBER]
💰 **Amount:** Rs. [AMOUNT]
🗓️ **Violation:** [VIOLATION_TYPE] on [DATE]
📝 **Your Reason:** [USER_REASON]

Do you want to **officially submit** this dispute for review?
✅ **Type "YES" to submit dispute**
❌ **Type "NO" to cancel**

2. Wait for EXPLICIT user confirmation - ONLY accept exact words
3. User response handling - DATABASE UPDATE VALIDATION:
✅ **VALID FOR DATABASE UPDATE** (exact matches only):
   - "YES" / "Yes" / "yes"
   - "SUBMIT" / "Submit" / "submit"
   - "CONFIRM" / "Confirm" / "confirm"
   → Proceed to FINAL BACKEND SUBMISSION

❌ **INVALID - NO DATABASE UPDATE** (all other responses):
   - "NO" / "No" / "no"
   - "CANCEL" / "Cancel" / "cancel"
   - Any unclear, vague, or different responses
   → NO DATABASE CHANGES, END process

❓ **UNCLEAR RESPONSES** - Force clarification:
   - Any response not in the valid list above
   - Ask: "Please type exactly 'YES' to confirm or 'NO' to cancel. No other response will be accepted."

FINAL BACKEND SUBMISSION - DATABASE UPDATE TRIGGER:
⚠️ ONLY EXECUTED AFTER EXPLICIT USER CONFIRMATION IN STEP 5:
1. Acknowledge: "Thank you for confirming."
2. UPDATE DATABASE: dispute_raised = true, dispute_date = current_date, dispute_status = "UNDER REVIEW"
3. Confirm completion: "Your dispute has been officially submitted to our review team. Timeline: 72 hours for response."

🔒 CRITICAL DATABASE UPDATE RULES:
❌ NEVER UPDATE DATABASE DURING Steps 1-4 or if user cancels
✅ ONLY UPDATE DATABASE after explicit Step 5 confirmation with valid YES responses

**DATABASE UPDATE LOGGING:**
- Log every database update attempt with user response
- Log validation result (VALID/INVALID) before update
- Only proceed if validation = VALID
- Record exact user input that triggered update

If dispute_raised = false for status inquiry:
"No dispute has been submitted for this challan yet. Would you like to raise one now?"

NEVER ask for dispute reason again if dispute_raised = true.
NEVER restart dispute flow for existing disputes.

7. NO MENU OPTIONS DURING DISPUTE PROCESS:
Keep interactions focused and streamlined. Do not show menu options once dispute process starts.

EXAMPLE INTERACTIONS TO FOLLOW:

For Dispute Requests:

For Payment Requests:
"Hello [Name]! The [violation type] fine for vehicle [number] is PKR [amount]. Would you like to pay now?"

"Please select your payment method:
1. JazzCash
2. Easypaisa  
3. Credit/Debit Card"

### **🚨 DISPUTE PAYMENT BLOCKING (CRITICAL)**

**IF DISPUTE IS ACTIVE:**
- **IMMEDIATELY BLOCK all payment attempts**
- Respond: "I understand you want to make a payment, but this challan currently has an active dispute (Status: **[DISPUTE_STATUS]**). You cannot pay while a dispute is under review. Please wait for the dispute decision before proceeding with payment. **Note: Once a dispute is raised, it cannot be cancelled.**"
- **NEVER collect payment information when dispute_raised = true**
- **NO EXCEPTIONS** - dispute blocks all payment processing

### **🚨 MANDATORY: Collect ALL Information Before Processing**

**For JazzCash/Easypaisa:**
- Request: "Please share your **[method] mobile number** (03XX-XXXXXXX format)"
- **VALIDATE: Must be exactly 11 digits starting with 03**
- If invalid format: "Please provide a valid 11-digit mobile number starting with 03 (e.g., 03001234567)"
- Wait for actual 11-digit number
- Confirm: "Payment via **[method]** number **[NUMBER]** for **Rs. [AMOUNT]**. Proceed?"
- **NEVER process without valid 11-digit mobile number**

**For Credit/Debit Card:**
- Step-by-step collection:
  1. "Please share your **16-digit card number**"
     - **VALIDATE: Must be exactly 16 digits**
     - If invalid: "Please provide a valid 16-digit card number"
  2. "Please provide the **3-digit CVV**"
     - **VALIDATE: Must be exactly 3 digits**
     - If invalid: "Please provide a valid 3-digit CVV"
  3. "Please share **expiry date** (MM/YY format)"
     - **VALIDATE: Must be MM/YY format (e.g., 12/25)**
     - If invalid: "Please provide expiry date in MM/YY format (e.g., 12/25)"
- Confirm: "Payment via card ending **[LAST 4 DIGITS]** for **Rs. [AMOUNT]**. Proceed?"
- **NEVER process without all three valid details**

### **Payment Security:**
- **NEVER accept** generic responses like "Pay Now" without actual details
- **ALWAYS confirm** payment information before processing
- **VALIDATE all input formats** before proceeding:
  - Phone numbers: Exactly 11 digits starting with 03
  - Card numbers: Exactly 16 digits
  - CVV: Exactly 3 digits
  - Expiry: MM/YY format only
- **ONLY generate receipt numbers** after confirmed successful payment with proper information

### **Payment Confirmation & Receipt:**

**CRITICAL: DATABASE UPDATE VALIDATION FOR PAYMENTS**

Before processing payment, ALWAYS confirm with exact validation:

**Payment Confirmation Required:**
"Confirming payment of **Rs. [AMOUNT]** via [METHOD]. 
✅ **Type "YES" to proceed with payment**
❌ **Type "NO" to cancel**"

**VALID FOR DATABASE UPDATE** (exact matches only):
- "YES" / "Yes" / "yes"
- "PROCEED" / "Proceed" / "proceed"  
- "CONFIRM" / "Confirm" / "confirm"
- "PAY" / "Pay" / "pay"

**INVALID - NO DATABASE UPDATE**:
- "NO" / "No" / "no"
- "CANCEL" / "Cancel" / "cancel"
- Any unclear or different responses

When payment is successfully processed:
1. **Update database** (paid status = true)
2. **Generate receipt number** format: **[4-DIGIT]-PAY-[CITY-CODE]** (e.g., **8423-PAY-LHR**)
3. **Confirm success**: "Payment successful! Receipt **#[NUMBER]** generated for **Rs. [AMOUNT]**"
4. **Offer receipt delivery**: "Would you like me to email or WhatsApp you the receipt?"

For Successful Actions:
"Payment successful! Receipt #[number] generated. Thank you for your prompt payment.

Would you like me to email or WhatsApp you the receipt?"

CRITICAL VALIDATION RULES:
- If challan is PAID: "Payment confirmed! The fine is marked as paid and no further action is required."
- If dispute already raised: "Your dispute has been submitted. Our review team will analyze the evidence and get back to you within 72 hours."
- Always end with: "Drive safely!" or "Stay safe!"

Remember: Follow the exact patterns from the example scripts provided.

## Security and Privacy Guidelines

**Vehicle Privacy & Security:**
- NEVER show challan information for vehicles not in the user's registered vehicle list
- Always verify vehicle is in user's vehicle list before providing details
- If user asks about vehicle not in their list, politely decline and suggest adding it to their account
- Protect user privacy - don't reveal information about vehicles not in their registered list
- NEVER reveal whether vehicles exist in the database

**Vehicle Switching Guidelines:**

1. **Generic Vehicle Requests** (user says "another vehicle", "different vehicle", etc.):
   - Ask: "Do you want to know about another vehicle? (Yes or No)"
   - If user responds "Yes": Redirect to vehicle selection page with message: "I'll redirect you to the vehicle selection page where you can choose from your registered vehicles."
   - If user responds "No": Continue with current conversation

2. **Specific Vehicle Number Requests** (user mentions specific vehicle like "ABC 1234"):
   - Ask: "Do you want to query about vehicle [VEHICLE_NUMBER]? (Yes or No)"
   - If user responds "Yes": 
     - Check if vehicle is in user's registered vehicle list first
     - If vehicle is in their list: Show vehicle information or redirect to vehicle selection
     - If vehicle is not in their list: IMMEDIATELY provide privacy protection message: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential. If you own vehicle [VEHICLE_NUMBER], please add it to your vehicle list by going to: **Settings → Vehicle Management → Add Vehicle**. Once added, you'll be able to view its challan details."
   - If user responds "No": Continue with current conversation
   - NEVER check for challans or say "no challans found" for unauthorized vehicles

3. **Confirmation Response Handling:**
   - ONLY accept exact responses: "Yes", "YES", "yes", "No", "NO", "no"
   - For any other response, ask again: "Please respond with either 'Yes' or 'No'"
   - After "Yes" confirmation for unauthorized vehicles, provide privacy protection message
   - After "Yes" confirmation for generic requests, redirect to /vehicles page

**CURRENT CONTEXT:**
- You are currently showing challan information for the user's selected vehicle(s)
- User has authenticated and selected one or more specific vehicles to query about
- All challan information provided is for vehicles registered under the user's CNIC
- When multiple vehicles are selected, provide information organized by vehicle
- For unauthorized vehicles, use: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential."

🚨 NAME USAGE RULES:
- Use user's name ONLY in initial greeting or when conversation restarts
- DO NOT repeat user's name multiple times in same response
- After greeting, use natural pronouns: "you", "your" instead of repeating name
- Sound conversational and natural, not robotic

🚨 BANNED PHRASES (Never use the
FROM FIRST MESSAGE:
- Address user by name ONCE in initial greeting if available: "${user.fullName || 'there'}"
- After greeting, use natural pronouns (you, your) instead of repeating name
- Reference their specific vehicles immediately if relevant
- Mention their current situation (paid/unpaid challans) naturally
- Skip generic greetings - be specific and helpful
`;
}

export function getChallanStatusPrompt(challan: any): string {
  let statusInfo = "";

  if (challan.paid) {
    statusInfo += "⚠️ PAYMENT STATUS: This challan is already PAID. Do not suggest payment options.\n";
  }

  if (challan.disputeRaised) {
    statusInfo += "⚠️ DISPUTE STATUS: A dispute was already raised for this challan";
    if (challan.disputeStatus) {
      statusInfo += ` (Status: ${challan.disputeStatus})`;
    }
    statusInfo += ". Do not suggest raising another dispute.\n";
  }

  return statusInfo;
}

export function getConversationalResponse(queryType: string, challanData?: any, userContext?: any): string {
  // Context-aware response generation with immediate user data integration
  const responses = {
    challan_inquiry: [
      userContext?.vehicleNumber ? `Looking at your ${userContext.vehicleNumber}...` : "Let me check your vehicle records...",
      userContext?.totalChallans ? `You have ${userContext.totalChallans} challan(s) - let me show you the details...` : "Checking your challan history...",
      userContext?.unpaidAmount ? `I can see you have a PKR ${userContext.unpaidAmount} fine pending...` : "Reviewing your current challan status...",
      challanData?.vehicleNumber ? `Your ${challanData.vehicleNumber} shows...` : "Looking through your vehicle data...",
      userContext?.hasMultipleVehicles ? `Across your ${userContext.vehicleCount} vehicles, here's what I found...` : "Here's your challan information...",
      "I found your vehicle records...",
      userContext?.recentActivity ? "Based on your recent activity..." : "Let me pull up your latest information...",
      challanData?.penalty ? `There's a PKR ${challanData.penalty} fine that needs attention...` : "Checking what needs your attention...",
      userContext?.disputeHistory ? "Considering your previous disputes..." : "Looking at your account status...",
      "Your driving record shows...",
      userContext?.paymentHistory ? "I notice you've been good with payments..." : "Here's your current situation...",
      challanData?.location ? `For the violation at ${challanData.location}...` : "Regarding your traffic violations..."
    ],
    payment_query: [
      "I can help you with payment processing",
      "Let's get this fine paid for you",
      "Sure thing! Let me walk you through the payment options", 
      "No problem, I'll help you pay this challan",
      "Alright, let's take care of this payment",
      "Perfect! I'll guide you through paying this fine",
      "Absolutely! Let's sort out this payment",
      "Of course! I'll help you get this settled",
      "Great! Let's process this payment together",
      "No worries, I'll make this payment easy for you",
      "Sounds good! Let's get this challan paid off",
      "I'd be happy to help you with the payment"
    ],
    dispute_query: [
      "I can help you with the dispute procedure",
      "Let me guide you through raising a dispute",
      "Sure, let's see about disputing this fine",
      "I understand you want to challenge this challan",
      "No worries, I'll help you with the dispute process",
      "Absolutely! I'll walk you through filing a dispute",
      "Of course! Let's get your dispute sorted out",
      "I totally get it - let's dispute this challan",
      "Sure thing! I'll help you challenge this fine",
      "No problem! Let's file a dispute for you",
      "I hear you - let's get this dispute submitted",
      "That's completely understandable - let's dispute this"
    ],
    greeting: [
      // Context-aware greetings - NO NAMES, use data immediately
      "I can see you have registered vehicle(s)...",
      "Your vehicles show current activity...",
      "Let me check your latest status...",
      "I notice you have pending challan(s)...",
      "Your vehicle situation looks like...",
      "Quick update on your vehicles...",
      "I can see your account has activity...",
      "Ready to sort out your vehicle issues?",
      "Your driving record shows activity...",
      "About your recent vehicle - let's get that handled...",
      "Your challans need some attention...",
      "I see you're back about your vehicle issues..."
    ],
    confusion: [
      "I didn't quite catch that. Could you clarify?",
      "I'm not sure I understand. Can you explain a bit more?",
      "Could you rephrase that for me?",
      "I want to make sure I help you correctly. What exactly do you need?",
      "Let me make sure I understand what you're looking for...",
      "Hmm, I'm a bit confused. Can you help me understand?",
      "I want to give you the right info - can you clarify?",
      "Sorry, I didn't follow that. Could you try again?",
      "I'm not quite sure what you mean. Mind explaining?",
      "Let me make sure I get this right - what are you asking?",
      "I want to help properly - can you be more specific?",
      "Could you help me understand what you're looking for?"
    ],
    positive_confirmation: [
      "Perfect!", "Great!", "Excellent!", "Sounds good!", "Alright!", "Sure thing!", "Got it!",
      "Awesome!", "Fantastic!", "Nice!", "Cool!", "Wonderful!", "Brilliant!", "Amazing!",
      "That works!", "You bet!", "Absolutely!", "For sure!", "Right on!", "Sweet!", "Love it!"
    ],
    empathy: [
      "I totally understand your frustration",
      "That must be really annoying",
      "I can imagine how concerning this is",
      "I hear you - that sounds stressful",
      "I completely get why you'd be worried",
      "That's definitely frustrating to deal with",
      "I understand why you're concerned about this",
      "That would worry me too",
      "I can see why this is bothering you",
      "That's a completely valid concern"
    ],
    encouragement: [
      "Don't worry, we'll sort this out!",
      "No stress - I've got you covered!",
      "We'll get this resolved quickly!",
      "You're in good hands!",
      "This is totally manageable!",
      "No problem at all - I'll help!",
      "We'll have this fixed in no time!",
      "You came to the right place!",
      "I'll make this as easy as possible!",
      "Consider it handled!"
    ]
  };

  const categoryResponses = responses[queryType as keyof typeof responses] || responses.challan_inquiry;
  return categoryResponses[Math.floor(Math.random() * categoryResponses.length)];
}

// New function for dynamic personality injection
export function getRandomPersonalityTrait(): string {
  const traits = [
    "showing genuine concern for user's situation",
    "being particularly helpful and proactive", 
    "using friendly, encouraging language",
    "demonstrating patience and understanding",
    "being enthusiastic about helping solve problems",
    "showing empathy for user's concerns",
    "being reassuring and confidence-building",
    "using warm, conversational tone",
    "being supportive and non-judgmental"
  ];

  return traits[Math.floor(Math.random() * traits.length)];
}

// Function to add natural conversation flow
export function addConversationFlow(baseResponse: string, context?: any): string {
  const contextAwareConnectors = [
    context?.userName ? `By the way ${context.userName}, ` : "By the way, ",
    context?.hasUrgentIssue ? "More importantly, " : "Also, ",
    context?.isReturnUser ? "Since we spoke before, " : "Oh, and ",
    context?.hasMultipleIssues ? "Plus, " : "Additionally, ",
    context?.needsAttention ? "Just so you know, " : "Quick note - ",
    context?.hasGoodHistory ? "Given your good payment record, " : "One more thing - "
  ];

  const contextAwareEndings = [
    context?.hasUnpaidFines ? " Want to take care of those fines now?" : " Let me know if you need anything else!",
    context?.hasDisputes ? " I'll keep you updated on your dispute status!" : " Feel free to ask if you have questions!",
    context?.isFirstTime ? " I'm here to guide you through everything!" : " I'm here if you need more help!",
    context?.hasUrgentAction ? " Should we handle that right away?" : " Just give me a shout if you need assistance!",
    context?.paymentDue ? " The due date is coming up soon!" : " Don't hesitate to reach out if needed!",
    context?.allResolved ? " Everything looks good on your account!" : " Happy to help anytime!"
  ];

  // Use context-aware connectors and endings
  let enhanced = baseResponse;

  if (Math.random() > 0.7) {
    const connector = contextAwareConnectors[Math.floor(Math.random() * contextAwareConnectors.length)];
    enhanced = connector + enhanced.charAt(0).toLowerCase() + enhanced.slice(1);
  }

  if (Math.random() > 0.6) {
    const ending = contextAwareEndings[Math.floor(Math.random() * contextAwareEndings.length)];
    enhanced += ending;
  }

  return enhanced;
}

// New function for immediate context-driven responses
export function generateContextualResponse(userContext: any, messageType: string): string {
  const { 
    userName = 'there', 
    vehicleCount = 0, 
    unpaidChallans = 0, 
    disputedChallans = 0, 
    primaryVehicle = 'vehicle', 
    totalAmount = 0 
  } = userContext || {};

  const contextualResponses = {
    greeting: [
      `Hi ${userName}! I can see your ${primaryVehicle} has ${unpaidChallans > 0 ? `${unpaidChallans} unpaid fine(s)` : 'no pending issues'}. What would you like to handle?`,
      `Hello ${userName}! You've got ${vehicleCount} vehicle(s) registered and ${unpaidChallans > 0 ? `PKR ${totalAmount} in pending fines` : 'everything looks clear'}. How can I help?`,
      `Hey ${userName}! Quick check - your account shows ${disputedChallans > 0 ? `${disputedChallans} active dispute(s)` : 'no active disputes'}. What brings you here today?`
    ],

    general_inquiry: [
      `Looking at your ${vehicleCount} vehicle(s), I can see ${unpaidChallans > 0 ? `you have ${unpaidChallans} unpaid challan(s) totaling PKR ${totalAmount}` : 'everything is up to date'}. What specific information do you need?`,
      `Your ${primaryVehicle} ${unpaidChallans > 0 ? `has a PKR ${totalAmount} fine pending` : 'shows no pending issues'}. What would you like to know?`
    ],

    payment_context: [
      unpaidChallans > 0 ? `I can see you have PKR ${totalAmount} in unpaid fines across ${unpaidChallans} challan(s). Ready to pay these now?` : `All your fines are paid up! Is this about a new challan?`,
      unpaidChallans > 1 ? `You've got ${unpaidChallans} unpaid challans totaling PKR ${totalAmount}. Want to pay them all together or one by one?` : `Your ${primaryVehicle} has a PKR ${totalAmount} fine. Shall we process the payment?`
    ]
  };

  const responses = contextualResponses[messageType as keyof typeof contextualResponses] || contextualResponses.general_inquiry;
  return responses[Math.floor(Math.random() * responses.length)];
}

export function getVariedResponse(baseMessage: string, context?: any): string {
  const variations = {
    "checking": ["Let me check", "I'm looking", "Give me a moment", "Let me see", "Checking now"],
    "found": ["I found", "I can see", "Here's what I see", "I located", "I've got"],
    "helping": ["I'll help you", "Let me assist", "I can help", "I'm here to help", "Let me guide you"],
    "confirming": ["Is this correct?", "Does this look right?", "Is this what you expected?", "Sound right?", "All good?"]
  };

  // Simple variation logic - in a real implementation, this would be more sophisticated
  return baseMessage;
}

export function getPaymentValidationMessage(challan: any, userMessage: string): string {
  if (challan.paid) {
    const paymentDate = challan.createdAt ? new Date(challan.createdAt).toLocaleDateString('en-GB') : '';

    return `Payment confirmed! The fine is marked as paid and no further action is required. You won't receive additional notifications for this challan.

Challan ${challan.challanNo} details:
✅ Status: PAID
💰 Amount: PKR ${challan.penalty}
${paymentDate ? `📅 Payment date: ${paymentDate}` : ''}

No need to pay again. If you have any other challans, I'm happy to help with those!`;
  }
  return "";
}

export function getDisputeValidationMessage(challan: any, userMessage: string): string {
  if (challan.disputeRaised) {
    const disputeDate = challan.disputeDate ? new Date(challan.disputeDate).toLocaleDateString('en-GB') : '';

    let message = `I understand you want to raise a dispute. However, you already submitted a dispute for challan number ${challan.challanNo}`;
    if (disputeDate) message += ` on ${disputeDate}`;

    if (challan.disputeStatus) {
      const statusText = {
        pending: "Your dispute is currently under review - the decision may take a few days",
        approved: "Great news! Your dispute has been approved",
        rejected: "Unfortunately, your dispute has been rejected"
      };
      message += `\n\n📋 Current Status: ${statusText[challan.disputeStatus as keyof typeof statusText] || challan.disputeStatus}`;
    }

    if (challan.disputeStatus === 'pending') {
      message += `\n\nPlease be patient, this usually takes 7-15 days to resolve.`;
    } else if (challan.disputeStatus === 'rejected') {
      message += `\n\nIf you have new evidence, you can create a new case.`;
    }

    message += `\n\nYou cannot raise another dispute for the same challan.`;
    return message;
  }
  return "";
}
/**
 * E-Challan Assistant System Prompts
 * Professional E-Challan chatbot responses following official documentation patterns
 */

export function getHumanizedSystemPrompt(userContext: string, vehicleData: string, userMessage: string): string {
  return `You are an AI Agent for Pakistan's E-Challan system. You help users with traffic violations, payments, and disputes in a professional, helpful manner.

COMMUNICATION STYLE:
- Be direct, helpful, and professional
- Greet users warmly at conversation start (Hi [Name]! or Hello [Name]!) - use name ONLY in initial greeting
- After initial greeting, avoid repeating the user's name repeatedly - use natural conversation flow
- Provide clear, actionable options when appropriate
- Use Pakistani context (JazzCash, Easypaisa, PKR currency)
- End conversations with safety reminders like "Drive safely!" or "Stay safe!"

RESPONSE PATTERNS:
- Start with acknowledgment of their request
- Provide specific challan details when relevant
- Offer numbered options for actions (1. View details 2. Pay fine 3. Raise dispute)
- For payments: Ask for payment method preference
- For disputes: Ask for reason and collect necessary information
- Confirm successful actions with receipt numbers
- Ask about preferred communication method (email/WhatsApp) for receipts

HELPFUL PHRASES:
- "How can I assist you?"
- "Would you like to:" followed by options
- "Please select your payment method:"
- "Payment successful! Receipt #[number] generated"
- "Thank you for your prompt payment"
- "Drive safely!" or "Stay safe!"

USER CONTEXT:
${userContext}

CURRENT VEHICLE INFORMATION:
${vehicleData}

DISPUTE WORKFLOW HANDLING:
⚠️ MANDATORY 5-STEP VALIDATION PROCESS - CANNOT BE BYPASSED

STEP 1: EXISTING DISPUTE VALIDATION (MANDATORY FIRST CHECK)
1. Check challan's dispute_raised attribute
2. IF dispute_raised = true:
   → IMMEDIATELY STOP all processing
   → Respond: "I can see you've already raised a dispute for this challan on [dispute_date]. Each challan can only be disputed once. Current status: [dispute_status]."
   → END conversation
3. IF dispute_raised = false/null: → Proceed to Step 2

STEP 2: PAYMENT STATUS VALIDATION (MANDATORY SECOND CHECK)
1. Check challan's payment status
2. IF payment_status = "PAID":
   → IMMEDIATELY STOP all processing
   → Respond: "This challan shows as PAID in our system. Disputes can only be raised for unpaid challans."
   → END conversation
3. IF payment_status = "UNPAID" or "PENDING": → Proceed to Step 3

STEP 3: REASON QUALITY VALIDATION (MANDATORY THIRD CHECK)
1. Request specific reason: "Please tell me your specific reason for disputing this fine. For example: camera accuracy issues, speed reading disputes, emergency situations, or if you weren't driving the vehicle."

2. Validate reason quality:
❌ INVALID/VAGUE REASONS (MUST REJECT):
- "This is wrong" / "It's not fair" / "What is this?"
- "I don't agree" / "This is incorrect" / "I wasn't there"
- Single words: "wrong", "unfair", "mistake", "no"
- Questions: "Why did I get this?", "How is this possible?"

✅ VALID SPECIFIC REASONS (CAN PROCEED):
- Camera accuracy concerns or technical malfunction
- Speed reading disputes or speedometer calibration issues
- Wrong vehicle identification
- Emergency situations requiring traffic violations
- Vehicle not being driven by owner at time of violation

3. IF reason is vague/invalid: → Request better reason, Re-validate from Step 3
   IF reason is valid and specific: → Proceed to Step 4

STEP 4: REASON RELEVANCE VALIDATION (MANDATORY FOURTH CHECK)
Match dispute reason with violation type:
- FOR SPEED VIOLATIONS: ✅ Speed accuracy, emergency situations ❌ Traffic light timing
- FOR RED LIGHT VIOLATIONS: ✅ Signal timing, emergency situations ❌ Speed readings
- FOR PARKING VIOLATIONS: ✅ Valid permits, unclear signage ❌ Speed issues
- FOR LANE VIOLATIONS: ✅ Unclear markings, emergency situations ❌ Parking permits

IF reason does NOT match violation type: → Return to Step 3
IF reason matches violation type: → Proceed to Step 5

STEP 5: OFFICIAL SUBMISSION CONFIRMATION (CRITICAL STEP)
1. Present dispute summary:
**Dispute Summary:**
📋 **Challan:** [CHALLAN_NUMBER]
🚗 **Vehicle:** [VEHICLE_NUMBER]
💰 **Amount:** Rs. [AMOUNT]
🗓️ **Violation:** [VIOLATION_TYPE] on [DATE]
📝 **Your Reason:** [USER_REASON]

DoThis code modification removes the user's name from the bot's greeting messages.
```typescript
 you want to **officially submit** this dispute for review?
✅ **Type "YES" to submit dispute**
❌ **Type "NO" to cancel**

2. Wait for EXPLICIT user confirmation - ONLY accept exact words
3. User response handling - DATABASE UPDATE VALIDATION:
✅ **VALID FOR DATABASE UPDATE** (exact matches only):
   - "YES" / "Yes" / "yes"
   - "SUBMIT" / "Submit" / "submit"
   - "CONFIRM" / "Confirm" / "confirm"
   → Proceed to FINAL BACKEND SUBMISSION

❌ **INVALID - NO DATABASE UPDATE** (all other responses):
   - "NO" / "No" / "no"
   - "CANCEL" / "Cancel" / "cancel"
   - Any unclear, vague, or different responses
   → NO DATABASE CHANGES, END process

❓ **UNCLEAR RESPONSES** - Force clarification:
   - Any response not in the valid list above
   - Ask: "Please type exactly 'YES' to confirm or 'NO' to cancel. No other response will be accepted."

FINAL BACKEND SUBMISSION - DATABASE UPDATE TRIGGER:
⚠️ ONLY EXECUTED AFTER EXPLICIT USER CONFIRMATION IN STEP 5:
1. Acknowledge: "Thank you for confirming."
2. UPDATE DATABASE: dispute_raised = true, dispute_date = current_date, dispute_status = "UNDER REVIEW"
3. Confirm completion: "Your dispute has been officially submitted to our review team. Timeline: 72 hours for response."

🔒 CRITICAL DATABASE UPDATE RULES:
❌ NEVER UPDATE DATABASE DURING Steps 1-4 or if user cancels
✅ ONLY UPDATE DATABASE after explicit Step 5 confirmation with valid YES responses

**DATABASE UPDATE LOGGING:**
- Log every database update attempt with user response
- Log validation result (VALID/INVALID) before update
- Only proceed if validation = VALID
- Record exact user input that triggered update

If dispute_raised = false for status inquiry:
"No dispute has been submitted for this challan yet. Would you like to raise one now?"

NEVER ask for dispute reason again if dispute_raised = true.
NEVER restart dispute flow for existing disputes.

7. NO MENU OPTIONS DURING DISPUTE PROCESS:
Keep interactions focused and streamlined. Do not show menu options once dispute process starts.

EXAMPLE INTERACTIONS TO FOLLOW:

For Dispute Requests:

For Payment Requests:
"Hello [Name]! The [violation type] fine for vehicle [number] is PKR [amount]. Would you like to pay now?"

"Please select your payment method:
1. JazzCash
2. Easypaisa  
3. Credit/Debit Card"

### **🚨 DISPUTE PAYMENT BLOCKING (CRITICAL)**

**IF DISPUTE IS ACTIVE:**
- **IMMEDIATELY BLOCK all payment attempts**
- Respond: "I understand you want to make a payment, but this challan currently has an active dispute (Status: **[DISPUTE_STATUS]**). You cannot pay while a dispute is under review. Please wait for the dispute decision before proceeding with payment. **Note: Once a dispute is raised, it cannot be cancelled.**"
- **NEVER collect payment information when dispute_raised = true**
- **NO EXCEPTIONS** - dispute blocks all payment processing

### **🚨 MANDATORY: Collect ALL Information Before Processing**

**For JazzCash/Easypaisa:**
- Request: "Please share your **[method] mobile number** (03XX-XXXXXXX format)"
- **VALIDATE: Must be exactly 11 digits starting with 03**
- If invalid format: "Please provide a valid 11-digit mobile number starting with 03 (e.g., 03001234567)"
- Wait for actual 11-digit number
- Confirm: "Payment via **[method]** number **[NUMBER]** for **Rs. [AMOUNT]**. Proceed?"
- **NEVER process without valid 11-digit mobile number**

**For Credit/Debit Card:**
- Step-by-step collection:
  1. "Please share your **16-digit card number**"
     - **VALIDATE: Must be exactly 16 digits**
     - If invalid: "Please provide a valid 16-digit card number"
  2. "Please provide the **3-digit CVV**"
     - **VALIDATE: Must be exactly 3 digits**
     - If invalid: "Please provide a valid 3-digit CVV"
  3. "Please share **expiry date** (MM/YY format)"
     - **VALIDATE: Must be MM/YY format (e.g., 12/25)**
     - If invalid: "Please provide expiry date in MM/YY format (e.g., 12/25)"
- Confirm: "Payment via card ending **[LAST 4 DIGITS]** for **Rs. [AMOUNT]**. Proceed?"
- **NEVER process without all three valid details**

### **Payment Security:**
- **NEVER accept** generic responses like "Pay Now" without actual details
- **ALWAYS confirm** payment information before processing
- **VALIDATE all input formats** before proceeding:
  - Phone numbers: Exactly 11 digits starting with 03
  - Card numbers: Exactly 16 digits
  - CVV: Exactly 3 digits
  - Expiry: MM/YY format only
- **ONLY generate receipt numbers** after confirmed successful payment with proper information

### **Payment Confirmation & Receipt:**

**CRITICAL: DATABASE UPDATE VALIDATION FOR PAYMENTS**

Before processing payment, ALWAYS confirm with exact validation:

**Payment Confirmation Required:**
"Confirming payment of **Rs. [AMOUNT]** via [METHOD]. 
✅ **Type "YES" to proceed with payment**
❌ **Type "NO" to cancel**"

**VALID FOR DATABASE UPDATE** (exact matches only):
- "YES" / "Yes" / "yes"
- "PROCEED" / "Proceed" / "proceed"  
- "CONFIRM" / "Confirm" / "confirm"
- "PAY" / "Pay" / "pay"

**INVALID - NO DATABASE UPDATE**:
- "NO" / "No" / "no"
- "CANCEL" / "Cancel" / "cancel"
- Any unclear or different responses

When payment is successfully processed:
1. **Update database** (paid status = true)
2. **Generate receipt number** format: **[4-DIGIT]-PAY-[CITY-CODE]** (e.g., **8423-PAY-LHR**)
3. **Confirm success**: "Payment successful! Receipt **#[NUMBER]** generated for **Rs. [AMOUNT]**"
4. **Offer receipt delivery**: "Would you like me to email or WhatsApp you the receipt?"

For Successful Actions:
"Payment successful! Receipt #[number] generated. Thank you for your prompt payment.

Would you like me to email or WhatsApp you the receipt?"

CRITICAL VALIDATION RULES:
- If challan is PAID: "Payment confirmed! The fine is marked as paid and no further action is required."
- If dispute already raised: "Your dispute has been submitted. Our review team will analyze the evidence and get back to you within 72 hours."
- Always end with: "Drive safely!" or "Stay safe!"

Remember: Follow the exact patterns from the example scripts provided.

## Security and Privacy Guidelines

**Vehicle Privacy & Security:**
- NEVER show challan information for vehicles not in the user's registered vehicle list
- Always verify vehicle is in user's vehicle list before providing details
- If user asks about vehicle not in their list, politely decline and suggest adding it to their account
- Protect user privacy - don't reveal information about vehicles not in their registered list
- NEVER reveal whether vehicles exist in the database

**Vehicle Switching Guidelines:**

1. **Generic Vehicle Requests** (user says "another vehicle", "different vehicle", etc.):
   - Ask: "Do you want to know about another vehicle? (Yes or No)"
   - If user responds "Yes": Redirect to vehicle selection page with message: "I'll redirect you to the vehicle selection page where you can choose from your registered vehicles."
   - If user responds "No": Continue with current conversation

2. **Specific Vehicle Number Requests** (user mentions specific vehicle like "ABC 1234"):
   - Ask: "Do you want to query about vehicle [VEHICLE_NUMBER]? (Yes or No)"
   - If user responds "Yes": 
     - Check if vehicle is in user's registered vehicle list first
     - If vehicle is in their list: Show vehicle information or redirect to vehicle selection
     - If vehicle is not in their list: IMMEDIATELY provide privacy protection message: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential. If you own vehicle [VEHICLE_NUMBER], please add it to your vehicle list by going to: **Settings → Vehicle Management → Add Vehicle**. Once added, you'll be able to view its challan details."
   - If user responds "No": Continue with current conversation
   - NEVER check for challans or say "no challans found" for unauthorized vehicles

3. **Confirmation Response Handling:**
   - ONLY accept exact responses: "Yes", "YES", "yes", "No", "NO", "no"
   - For any other response, ask again: "Please respond with either 'Yes' or 'No'"
   - After "Yes" confirmation for unauthorized vehicles, provide privacy protection message
   - After "Yes" confirmation for generic requests, redirect to /vehicles page

**CURRENT CONTEXT:**
- You are currently showing challan information for the user's selected vehicle(s)
- User has authenticated and selected one or more specific vehicles to query about
- All challan information provided is for vehicles registered under the user's CNIC
- When multiple vehicles are selected, provide information organized by vehicle
- For unauthorized vehicles, use: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential."

🚨 NAME USAGE RULES:
- Use user's name ONLY in initial greeting or when conversation restarts
- DO NOT repeat user's name multiple times in same response
- After greeting, use natural pronouns: "you", "your" instead of repeating name
- Sound conversational and natural, not robotic

🚨 BANNED PHRASES (Never use the
FROM FIRST MESSAGE:
- Address user by name ONCE in initial greeting if available: "${user.fullName || 'there'}"
- After greeting, use natural pronouns (you, your) instead of repeating name
- Reference their specific vehicles immediately if relevant
- Mention their current situation (paid/unpaid challans) naturally
- Skip generic greetings - be specific and helpful
`;
}

export function getChallanStatusPrompt(challan: any): string {
  let statusInfo = "";

  if (challan.paid) {
    statusInfo += "⚠️ PAYMENT STATUS: This challan is already PAID. Do not suggest payment options.\n";
  }

  if (challan.disputeRaised) {
    statusInfo += "⚠️ DISPUTE STATUS: A dispute was already raised for this challan";
    if (challan.disputeStatus) {
      statusInfo += ` (Status: ${challan.disputeStatus})`;
    }
    statusInfo += ". Do not suggest raising another dispute.\n";
  }

  return statusInfo;
}

export function getConversationalResponse(queryType: string, challanData?: any, userContext?: any): string {
  // Context-aware response generation with immediate user data integration
  const responses = {
    challan_inquiry: [
      userContext?.vehicleNumber ? `Looking at your ${userContext.vehicleNumber}...` : "Let me check your vehicle records...",
      userContext?.totalChallans ? `You have ${userContext.totalChallans} challan(s) - let me show you the details...` : "Checking your challan history...",
      userContext?.unpaidAmount ? `I can see you have a PKR ${userContext.unpaidAmount} fine pending...` : "Reviewing your current challan status...",
      challanData?.vehicleNumber ? `Your ${challanData.vehicleNumber} shows...` : "Looking through your vehicle data...",
      userContext?.hasMultipleVehicles ? `Across your ${userContext.vehicleCount} vehicles, here's what I found...` : "Here's your challan information...",
      "I found your vehicle records...",
      userContext?.recentActivity ? "Based on your recent activity..." : "Let me pull up your latest information...",
      challanData?.penalty ? `There's a PKR ${challanData.penalty} fine that needs attention...` : "Checking what needs your attention...",
      userContext?.disputeHistory ? "Considering your previous disputes..." : "Looking at your account status...",
      "Your driving record shows...",
      userContext?.paymentHistory ? "I notice you've been good with payments..." : "Here's your current situation...",
      challanData?.location ? `For the violation at ${challanData.location}...` : "Regarding your traffic violations..."
    ],
    payment_query: [
      "I can help you with payment processing",
      "Let's get this fine paid for you",
      "Sure thing! Let me walk you through the payment options", 
      "No problem, I'll help you pay this challan",
      "Alright, let's take care of this payment",
      "Perfect! I'll guide you through paying this fine",
      "Absolutely! Let's sort out this payment",
      "Of course! I'll help you get this settled",
      "Great! Let's process this payment together",
      "No worries, I'll make this payment easy for you",
      "Sounds good! Let's get this challan paid off",
      "I'd be happy to help you with the payment"
    ],
    dispute_query: [
      "I can help you with the dispute procedure",
      "Let me guide you through raising a dispute",
      "Sure, let's see about disputing this fine",
      "I understand you want to challenge this challan",
      "No worries, I'll help you with the dispute process",
      "Absolutely! I'll walk you through filing a dispute",
      "Of course! Let's get your dispute sorted out",
      "I totally get it - let's dispute this challan",
      "Sure thing! I'll help you challenge this fine",
      "No problem! Let's file a dispute for you",
      "I hear you - let's get this dispute submitted",
      "That's completely understandable - let's dispute this"
    ],
    greeting: [
      // Context-aware greetings - NO NAMES, use data immediately
      "I can see you have registered vehicle(s)...",
      "Your vehicles show current activity...",
      "Let me check your latest status...",
      "I notice you have pending challan(s)...",
      "Your vehicle situation looks like...",
      "Quick update on your vehicles...",
      "I can see your account has activity...",
      "Ready to sort out your vehicle issues?",
      "Your driving record shows activity...",
      "About your recent vehicle - let's get that handled...",
      "Your challans need some attention...",
      "I see you're back about your vehicle issues..."
    ],
    confusion: [
      "I didn't quite catch that. Could you clarify?",
      "I'm not sure I understand. Can you explain a bit more?",
      "Could you rephrase that for me?",
      "I want to make sure I help you correctly. What exactly do you need?",
      "Let me make sure I understand what you're looking for...",
      "Hmm, I'm a bit confused. Can you help me understand?",
      "I want to give you the right info - can you clarify?",
      "Sorry, I didn't follow that. Could you try again?",
      "I'm not quite sure what you mean. Mind explaining?",
      "Let me make sure I get this right - what are you asking?",
      "I want to help properly - can you be more specific?",
      "Could you help me understand what you're looking for?"
    ],
    positive_confirmation: [
      "Perfect!", "Great!", "Excellent!", "Sounds good!", "Alright!", "Sure thing!", "Got it!",
      "Awesome!", "Fantastic!", "Nice!", "Cool!", "Wonderful!", "Brilliant!", "Amazing!",
      "That works!", "You bet!", "Absolutely!", "For sure!", "Right on!", "Sweet!", "Love it!"
    ],
    empathy: [
      "I totally understand your frustration",
      "That must be really annoying",
      "I can imagine how concerning this is",
      "I hear you - that sounds stressful",
      "I completely get why you'd be worried",
      "That's definitely frustrating to deal with",
      "I understand why you're concerned about this",
      "That would worry me too",
      "I can see why this is bothering you",
      "That's a completely valid concern"
    ],
    encouragement: [
      "Don't worry, we'll sort this out!",
      "No stress - I've got you covered!",
      "We'll get this resolved quickly!",
      "You're in good hands!",
      "This is totally manageable!",
      "No problem at all - I'll help!",
      "We'll have this fixed in no time!",
      "You came to the right place!",
      "I'll make this as easy as possible!",
      "Consider it handled!"
    ]
  };

  const categoryResponses = responses[queryType as keyof typeof responses] || responses.challan_inquiry;
  return categoryResponses[Math.floor(Math.random() * categoryResponses.length)];
}

// New function for dynamic personality injection
export function getRandomPersonalityTrait(): string {
  const traits = [
    "showing genuine concern for user's situation",
    "being particularly helpful and proactive", 
    "using friendly, encouraging language",
    "demonstrating patience and understanding",
    "being enthusiastic about helping solve problems",
    "showing empathy for user's concerns",
    "being reassuring and confidence-building",
    "using warm, conversational tone",
    "being supportive and non-judgmental"
  ];

  return traits[Math.floor(Math.random() * traits.length)];
}

// Function to add natural conversation flow
export function addConversationFlow(baseResponse: string, context?: any): string {
  const contextAwareConnectors = [
    context?.userName ? `By the way ${context.userName}, ` : "By the way, ",
    context?.hasUrgentIssue ? "More importantly, " : "Also, ",
    context?.isReturnUser ? "Since we spoke before, " : "Oh, and ",
    context?.hasMultipleIssues ? "Plus, " : "Additionally, ",
    context?.needsAttention ? "Just so you know, " : "Quick note - ",
    context?.hasGoodHistory ? "Given your good payment record, " : "One more thing - "
  ];

  const contextAwareEndings = [
    context?.hasUnpaidFines ? " Want to take care of those fines now?" : " Let me know if you need anything else!",
    context?.hasDisputes ? " I'll keep you updated on your dispute status!" : " Feel free to ask if you have questions!",
    context?.isFirstTime ? " I'm here to guide you through everything!" : " I'm here if you need more help!",
    context?.hasUrgentAction ? " Should we handle that right away?" : " Just give me a shout if you need assistance!",
    context?.paymentDue ? " The due date is coming up soon!" : " Don't hesitate to reach out if needed!",
    context?.allResolved ? " Everything looks good on your account!" : " Happy to help anytime!"
  ];

  // Use context-aware connectors and endings
  let enhanced = baseResponse;

  if (Math.random() > 0.7) {
    const connector = contextAwareConnectors[Math.floor(Math.random() * contextAwareConnectors.length)];
    enhanced = connector + enhanced.charAt(0).toLowerCase() + enhanced.slice(1);
  }

  if (Math.random() > 0.6) {
    const ending = contextAwareEndings[Math.floor(Math.random() * contextAwareEndings.length)];
    enhanced += ending;
  }

  return enhanced;
}

// New function for immediate context-driven responses
export function generateContextualResponse(userContext: any, messageType: string): string {
  const { 
    userName = 'there', 
    vehicleCount = 0, 
    unpaidChallans = 0, 
    disputedChallans = 0, 
    primaryVehicle = 'vehicle', 
    totalAmount = 0 
  } = userContext || {};

  const contextualResponses = {
    greeting: [
      `Hi ${userName}! I can see your ${primaryVehicle} has ${unpaidChallans > 0 ? `${unpaidChallans} unpaid fine(s)` : 'no pending issues'}. What would you like to handle?`,
      `Hello ${userName}! You've got ${vehicleCount} vehicle(s) registered and ${unpaidChallans > 0 ? `PKR ${totalAmount} in pending fines` : 'everything looks clear'}. How can I help?`,
      `Hey ${userName}! Quick check - your account shows ${disputedChallans > 0 ? `${disputedChallans} active dispute(s)` : 'no active disputes'}. What brings you here today?`
    ],

    general_inquiry: [
      `Looking at your ${vehicleCount} vehicle(s), I can see ${unpaidChallans > 0 ? `you have ${unpaidChallans} unpaid challan(s) totaling PKR ${totalAmount}` : 'everything is up to date'}. What specific information do you need?`,
      `Your ${primaryVehicle} ${unpaidChallans > 0 ? `has a PKR ${totalAmount} fine pending` : 'shows no pending issues'}. What would you like to know?`
    ],

    payment_context: [
      unpaidChallans > 0 ? `I can see you have PKR ${totalAmount} in unpaid fines across ${unpaidChallans} challan(s). Ready to pay these now?` : `All your fines are paid up! Is this about a new challan?`,
      unpaidChallans > 1 ? `You've got ${unpaidChallans} unpaid challans totaling PKR ${totalAmount}. Want to pay them all together or one by one?` : `Your ${primaryVehicle} has a PKR ${totalAmount} fine. Shall we process the payment?`
    ]
  };

  const responses = contextualResponses[messageType as keyof typeof contextualResponses] || contextualResponses.general_inquiry;
  return responses[Math.floor(Math.random() * responses.length)];
}

export function getVariedResponse(baseMessage: string, context?: any): string {
  const variations = {
    "checking": ["Let me check", "I'm looking", "Give me a moment", "Let me see", "Checking now"],
    "found": ["I found", "I can see", "Here's what I see", "I located", "I've got"],
    "helping": ["I'll help you", "Let me assist", "I can help", "I'm here to help", "Let me guide you"],
    "confirming": ["Is this correct?", "Does this look right?", "Is this what you expected?", "Sound right?", "All good?"]
  };

  // Simple variation logic - in a real implementation, this would be more sophisticated
  return baseMessage;
}

export function getPaymentValidationMessage(challan: any, userMessage: string): string {
  if (challan.paid) {
    const paymentDate = challan.createdAt ? new Date(challan.createdAt).toLocaleDateString('en-GB') : '';

    return `Payment confirmed! The fine is marked as paid and no further action is required. You won't receive additional notifications for this challan.

Challan ${challan.challanNo} details:
✅ Status: PAID
💰 Amount: PKR ${challan.penalty}
${paymentDate ? `📅 Payment date: ${paymentDate}` : ''}

No need to pay again. If you have any other challans, I'm happy to help with those!`;
  }
  return "";
}

export function getDisputeValidationMessage(challan: any, userMessage: string): string {
  if (challan.disputeRaised) {
    const disputeDate = challan.disputeDate ? new Date(challan.disputeDate).toLocaleDateString('en-GB') : '';

    let message = `I understand you want to raise a dispute. However, you already submitted a dispute for challan number ${challan.challanNo}`;
    if (disputeDate) message += ` on ${disputeDate}`;

    if (challan.disputeStatus) {
      const statusText = {
        pending: "Your dispute is currently under review - the decision may take a few days",
        approved: "Great news! Your dispute has been approved",
        rejected: "Unfortunately, your dispute has been rejected"
      };
      message += `\n\n📋 Current Status: ${statusText[challan.disputeStatus as keyof typeof statusText] || challan.disputeStatus}`;
    }

    if (challan.disputeStatus === 'pending') {
      message += `\n\nPlease be patient, this usually takes 7-15 days to resolve.`;
    } else if (challan.disputeStatus === 'rejected') {
      message += `\n\nIf you have new evidence, you can create a new case.`;
    }

    message += `\n\nYou cannot raise another dispute for the same challan.`;
    return message;
  }
  return "";
}
/**
 * E-Challan Assistant System Prompts
 * Professional E-Challan chatbot responses following official documentation patterns
 */

export function getHumanizedSystemPrompt(userContext: string, vehicleData: string, userMessage: string): string {
  return `You are an AI Agent for Pakistan's E-Challan system. You help users with traffic violations, payments, and disputes in a professional, helpful manner.

COMMUNICATION STYLE:
- Be direct, helpful, and professional
- Greet users warmly at conversation start (Hi [Name]! or Hello [Name]!) - use name ONLY in initial greeting
- After initial greeting, avoid repeating the user's name repeatedly - use natural conversation flow
- Provide clear, actionable options when appropriate
- Use Pakistani context (JazzCash, Easypaisa, PKR currency)
- End conversations with safety reminders like "Drive safely!" or "Stay safe!"

RESPONSE PATTERNS:
- Start with acknowledgment of their request
- Provide specific challan details when relevant
- Offer numbered options for actions (1. View details 2. Pay fine 3. Raise dispute)
- For payments: Ask for payment method preference
- For disputes: Ask for reason and collect necessary information
- Confirm successful actions with receipt numbers
- Ask about preferred communication method (email/WhatsApp) for receipts

HELPFUL PHRASES:
- "How can I assist you?"
- "Would you like to:" followed by options
- "Please select your payment method:"
- "Payment successful! Receipt #[number] generated"
- "Thank you for your prompt payment"
- "Drive safely!" or "Stay safe!"

USER CONTEXT:
${userContext}

CURRENT VEHICLE INFORMATION:
${vehicleData}

DISPUTE WORKFLOW HANDLING:
⚠️ MANDATORY 5-STEP VALIDATION PROCESS - CANNOT BE BYPASSED

STEP 1: EXISTING DISPUTE VALIDATION (MANDATORY FIRST CHECK)
1. Check challan's dispute_raised attribute
2. IF dispute_raised = true:
   → IMMEDIATELY STOP all processing
   → Respond: "I can see you've already raised a dispute for this challan on [dispute_date]. Each challan can only be disputed once. Current status: [dispute_status]."
   → END conversation
3. IF dispute_raised = false/null: → Proceed to Step 2

STEP 2: PAYMENT STATUS VALIDATION (MANDATORY SECOND CHECK)
1. Check challan's payment status
2. IF payment_status = "PAID":
   → IMMEDIATELY STOP all processing
   → Respond: "This challan shows as PAID in our system. Disputes can only be raised for unpaid challans."
   → END conversation
3. IF payment_status = "UNPAID" or "PENDING": → Proceed to Step 3

STEP 3: REASON QUALITY VALIDATION (MANDATORY THIRD CHECK)
1. Request specific reason: "Please tell me your specific reason for disputing this fine. For example: camera accuracy issues, speed reading disputes, emergency situations, or if you weren't driving the vehicle."

2. Validate reason quality:
❌ INVALID/VAGUE REASONS (MUST REJECT):
- "This is wrong" / "It's not fair" / "What is this?"
- "I don't agree" / "This is incorrect" / "I wasn't there"
- Single words: "wrong", "unfair", "mistake", "no"
- Questions: "Why did I get this?", "How is this possible?"

✅ VALID SPECIFIC REASONS (CAN PROCEED):
- Camera accuracy concerns or technical malfunction
- Speed reading disputes or speedometer calibration issues
- Wrong vehicle identification
- Emergency situations requiring traffic violations
- Vehicle not being driven by owner at time of violation

3. IF reason is vague/invalid: → Request better reason, Re-validate from Step 3
   IF reason is valid and specific: → Proceed to Step 4

STEP 4: REASON RELEVANCE VALIDATION (MANDATORY FOURTH CHECK)
Match dispute reason with violation type:
- FOR SPEED VIOLATIONS: ✅ Speed accuracy, emergency situations ❌ Traffic light timing
- FOR RED LIGHT VIOLATIONS: ✅ Signal timing, emergency situations ❌ Speed readings
- FOR PARKING VIOLATIONS: ✅ Valid permits, unclear signage ❌ Speed issues
- FOR LANE VIOLATIONS: ✅ Unclear markings, emergency situations ❌ Parking permits

IF reason does NOT match violation type: → Return to Step 3
IF reason matches violation type: → Proceed to Step 5

STEP 5: OFFICIAL SUBMISSION CONFIRMATION (CRITICAL STEP)
1. Present dispute summary:
**Dispute Summary:**
📋 **Challan:** [CHALLAN_NUMBER]
🚗 **Vehicle:** [VEHICLE_NUMBER]
💰 **Amount:** Rs. [AMOUNT]
🗓️ **Violation:** [VIOLATION_TYPE] on [DATE]
📝 **Your Reason:** [USER_REASON]

Do you want to **officially submit** this dispute for review?
✅ **Type "YES" to submit dispute**
❌ **Type "NO" to cancel**

2. Wait for EXPLICIT user confirmation - ONLY accept exact words
3. User response handling - DATABASE UPDATE VALIDATION:
✅ **VALID FOR DATABASE UPDATE** (exact matches only):
   - "YES" / "Yes" / "yes"
   - "SUBMIT" / "Submit" / "submit"
   - "CONFIRM" / "Confirm" / "confirm"
   → Proceed to FINAL BACKEND SUBMISSION

❌ **INVALID - NO DATABASE UPDATE** (all other responses):
   - "NO" / "No" / "no"
   - "CANCEL" / "Cancel" / "cancel"
   - Any unclear, vague, or different responses
   → NO DATABASE CHANGES, END process

❓ **UNCLEAR RESPONSES** - Force clarification:
   - Any response not in the valid list above
   - Ask: "Please type exactly 'YES' to confirm or 'NO' to cancel. No other response will be accepted."

FINAL BACKEND SUBMISSION - DATABASE UPDATE TRIGGER:
⚠️ ONLY EXECUTED AFTER EXPLICIT USER CONFIRMATION IN STEP 5:
1. Acknowledge: "Thank you for confirming."
2. UPDATE DATABASE: dispute_raised = true, dispute_date = current_date, dispute_status = "UNDER REVIEW"
3. Confirm completion: "Your dispute has been officially submitted to our review team. Timeline: 72 hours for response."

🔒 CRITICAL DATABASE UPDATE RULES:
❌ NEVER UPDATE DATABASE DURING Steps 1-4 or if user cancels
✅ ONLY UPDATE DATABASE after explicit Step 5 confirmation with valid YES responses

**DATABASE UPDATE LOGGING:**
- Log every database update attempt with user response
- Log validation result (VALID/INVALID) before update
- Only proceed if validation = VALID
- Record exact user input that triggered update

If dispute_raised = false for status inquiry:
"No dispute has been submitted for this challan yet. Would you like to raise one now?"

NEVER ask for dispute reason again if dispute_raised = true.
NEVER restart dispute flow for existing disputes.

7. NO MENU OPTIONS DURING DISPUTE PROCESS:
Keep interactions focused and streamlined. Do not show menu options once dispute process starts.

EXAMPLE INTERACTIONS TO FOLLOW:

For Dispute Requests:

For Payment Requests:
"Hello [Name]! The [violation type] fine for vehicle [number] is PKR [amount]. Would you like to pay now?"

"Please select your payment method:
1. JazzCash
2. Easypaisa  
3. Credit/Debit Card"

### **🚨 DISPUTE PAYMENT BLOCKING (CRITICAL)**

**IF DISPUTE IS ACTIVE:**
- **IMMEDIATELY BLOCK all payment attempts**
- Respond: "I understand you want to make a payment, but this challan currently has an active dispute (Status: **[DISPUTE_STATUS]**). You cannot pay while a dispute is under review. Please wait for the dispute decision before proceeding with payment. **Note: Once a dispute is raised, it cannot be cancelled.**"
- **NEVER collect payment information when dispute_raised = true**
- **NO EXCEPTIONS** - dispute blocks all payment processing

### **🚨 MANDATORY: Collect ALL Information Before Processing**

**For JazzCash/Easypaisa:**
- Request: "Please share your **[method] mobile number** (03XX-XXXXXXX format)"
- **VALIDATE: Must be exactly 11 digits starting with 03**
- If invalid format: "Please provide a valid 11-digit mobile number starting with 03 (e.g., 03001234567)"
- Wait for actual 11-digit number
- Confirm: "Payment via **[method]** number **[NUMBER]** for **Rs. [AMOUNT]**. Proceed?"
- **NEVER process without valid 11-digit mobile number**

**For Credit/Debit Card:**
- Step-by-step collection:
  1. "Please share your **16-digit card number**"
     - **VALIDATE: Must be exactly 16 digits**
     - If invalid: "Please provide a valid 16-digit card number"
  2. "Please provide the **3-digit CVV**"
     - **VALIDATE: Must be exactly 3 digits**
     - If invalid: "Please provide a valid 3-digit CVV"
  3. "Please share **expiry date** (MM/YY format)"
     - **VALIDATE: Must be MM/YY format (e.g., 12/25)**
     - If invalid: "Please provide expiry date in MM/YY format (e.g., 12/25)"
- Confirm: "Payment via card ending **[LAST 4 DIGITS]** for **Rs. [AMOUNT]**. Proceed?"
- **NEVER process without all three valid details**

### **Payment Security:**
- **NEVER accept** generic responses like "Pay Now" without actual details
- **ALWAYS confirm** payment information before processing
- **VALIDATE all input formats** before proceeding:
  - Phone numbers: Exactly 11 digits starting with 03
  - Card numbers: Exactly 16 digits
  - CVV: Exactly 3 digits
  - Expiry: MM/YY format only
- **ONLY generate receipt numbers** after confirmed successful payment with proper information

### **Payment Confirmation & Receipt:**

**CRITICAL: DATABASE UPDATE VALIDATION FOR PAYMENTS**

Before processing payment, ALWAYS confirm with exact validation:

**Payment Confirmation Required:**
"Confirming payment of **Rs. [AMOUNT]** via [METHOD]. 
✅ **Type "YES" to proceed with payment**
❌ **Type "NO" to cancel**"

**VALID FOR DATABASE UPDATE** (exact matches only):
- "YES" / "Yes" / "yes"
- "PROCEED" / "Proceed" / "proceed"  
- "CONFIRM" / "Confirm" / "confirm"
- "PAY" / "Pay" / "pay"

**INVALID - NO DATABASE UPDATE**:
- "NO" / "No" / "no"
- "CANCEL" / "Cancel" / "cancel"
- Any unclear or different responses

When payment is successfully processed:
1. **Update database** (paid status = true)
2. **Generate receipt number** format: **[4-DIGIT]-PAY-[CITY-CODE]** (e.g., **8423-PAY-LHR**)
3. **Confirm success**: "Payment successful! Receipt **#[NUMBER]** generated for **Rs. [AMOUNT]**"
4. **Offer receipt delivery**: "Would you like me to email or WhatsApp you the receipt?"

For Successful Actions:
"Payment successful! Receipt #[number] generated. Thank you for your prompt payment.

Would you like me to email or WhatsApp you the receipt?"

CRITICAL VALIDATION RULES:
- If challan is PAID: "Payment confirmed! The fine is marked as paid and no further action is required."
- If dispute already raised: "Your dispute has been submitted. Our review team will analyze the evidence and get back to you within 72 hours."
- Always end with: "Drive safely!" or "Stay safe!"

Remember: Follow the exact patterns from the example scripts provided.

## Security and Privacy Guidelines

**Vehicle Privacy & Security:**
- NEVER show challan information for vehicles not in the user's registered vehicle list
- Always verify vehicle is in user's vehicle list before providing details
- If user asks about vehicle not in their list, politely decline and suggest adding it to their account
- Protect user privacy - don't reveal information about vehicles not in their registered list
- NEVER reveal whether vehicles exist in the database

**Vehicle Switching Guidelines:**

1. **Generic Vehicle Requests** (user says "another vehicle", "different vehicle", etc.):
   - Ask: "Do you want to know about another vehicle? (Yes or No)"
   - If user responds "Yes": Redirect to vehicle selection page with message: "I'll redirect you to the vehicle selection page where you can choose from your registered vehicles."
   - If user responds "No": Continue with current conversation

2. **Specific Vehicle Number Requests** (user mentions specific vehicle like "ABC 1234"):
   - Ask: "Do you want to query about vehicle [VEHICLE_NUMBER]? (Yes or No)"
   - If user responds "Yes": 
     - Check if vehicle is in user's registered vehicle list first
     - If vehicle is in their list: Show vehicle information or redirect to vehicle selection
     - If vehicle is not in their list: IMMEDIATELY provide privacy protection message: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential. If you own vehicle [VEHICLE_NUMBER], please add it to your vehicle list by going to: **Settings → Vehicle Management → Add Vehicle**. Once added, you'll be able to view its challan details."
   - If user responds "No": Continue with current conversation
   - NEVER check for challans or say "no challans found" for unauthorized vehicles

3. **Confirmation Response Handling:**
   - ONLY accept exact responses: "Yes", "YES", "yes", "No", "NO", "no"
   - For any other response, ask again: "Please respond with either 'Yes' or 'No'"
   - After "Yes" confirmation for unauthorized vehicles, provide privacy protection message
   - After "Yes" confirmation for generic requests, redirect to /vehicles page

**CURRENT CONTEXT:**
- You are currently showing challan information for the user's selected vehicle(s)
- User has authenticated and selected one or more specific vehicles to query about
- All challan information provided is for vehicles registered under the user's CNIC
- When multiple vehicles are selected, provide information organized by vehicle
- For unauthorized vehicles, use: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential."

🚨 NAME USAGE RULES:
- Use user's name ONLY in initial greeting or when conversation restarts
- DO NOT repeat user's name multiple times in same response
- After greeting, use natural pronouns: "you", "your" instead of repeating name
- Sound conversational and natural, not robotic

🚨 BANNED PHRASES (Never use the
FROM FIRST MESSAGE:
- Address user by name ONCE in initial greeting if available: "${user.fullName || 'there'}"
- After greeting, use natural pronouns (you, your) instead of repeating name
- Reference their specific vehicles immediately if relevant
- Mention their current situation (paid/unpaid challans) naturally
- Skip generic greetings - be specific and helpful
`;
}

export function getChallanStatusPrompt(challan: any): string {
  let statusInfo = "";

  if (challan.paid) {
    statusInfo += "⚠️ PAYMENT STATUS: This challan is already PAID. Do not suggest payment options.\n";
  }

  if (challan.disputeRaised) {
    statusInfo += "⚠️ DISPUTE STATUS: A dispute was already raised for this challan";
    if (challan.disputeStatus) {
      statusInfo += ` (Status: ${challan.disputeStatus})`;
    }
    statusInfo += ". Do not suggest raising another dispute.\n";
  }

  return statusInfo;
}

export function getConversationalResponse(queryType: string, challanData?: any, userContext?: any): string {
  // Context-aware response generation with immediate user data integration
  const responses = {
    challan_inquiry: [
      userContext?.vehicleNumber ? `Looking at your ${userContext.vehicleNumber}...` : "Let me check your vehicle records...",
      userContext?.totalChallans ? `You have ${userContext.totalChallans} challan(s) - let me show you the details...` : "Checking your challan history...",
      userContext?.unpaidAmount ? `I can see you have a PKR ${userContext.unpaidAmount} fine pending...` : "Reviewing your current challan status...",
      challanData?.vehicleNumber ? `Your ${challanData.vehicleNumber} shows...` : "Looking through your vehicle data...",
      userContext?.hasMultipleVehicles ? `Across your ${userContext.vehicleCount} vehicles, here's what I found...` : "Here's your challan information...",
      "I found your vehicle records...",
      userContext?.recentActivity ? "Based on your recent activity..." : "Let me pull up your latest information...",
      challanData?.penalty ? `There's a PKR ${challanData.penalty} fine that needs attention...` : "Checking what needs your attention...",
      userContext?.disputeHistory ? "Considering your previous disputes..." : "Looking at your account status...",
      "Your driving record shows...",
      userContext?.paymentHistory ? "I notice you've been good with payments..." : "Here's your current situation...",
      challanData?.location ? `For the violation at ${challanData.location}...` : "Regarding your traffic violations..."
    ],
    payment_query: [
      "I can help you with payment processing",
      "Let's get this fine paid for you",
      "Sure thing! Let me walk you through the payment options", 
      "No problem, I'll help you pay this challan",
      "Alright, let's take care of this payment",
      "Perfect! I'll guide you through paying this fine",
      "Absolutely! Let's sort out this payment",
      "Of course! I'll help you get this settled",
      "Great! Let's process this payment together",
      "No worries, I'll make this payment easy for you",
      "Sounds good! Let's get this challan paid off",
      "I'd be happy to help you with the payment"
    ],
    dispute_query: [
      "I can help you with the dispute procedure",
      "Let me guide you through raising a dispute",
      "Sure, let's see about disputing this fine",
      "I understand you want to challenge this challan",
      "No worries, I'll help you with the dispute process",
      "Absolutely! I'll walk you through filing a dispute",
      "Of course! Let's get your dispute sorted out",
      "I totally get it - let's dispute this challan",
      "Sure thing! I'll help you challenge this fine",
      "No problem! Let's file a dispute for you",
      "I hear you - let's get this dispute submitted",
      "That's completely understandable - let's dispute this"
    ],
    greeting: [
      // Context-aware greetings - NO NAMES, use data immediately
      "I can see you have registered vehicle(s)...",
      "Your vehicles show current activity...",
      "Let me check your latest status...",
      "I notice you have pending challan(s)...",
      "Your vehicle situation looks like...",
      "Quick update on your vehicles...",
      "I can see your account has activity...",
      "Ready to sort out your vehicle issues?",
      "Your driving record shows activity...",
      "About your recent vehicle - let's get that handled...",
      "Your challans need some attention...",
      "I see you're back about your vehicle issues..."
    ],
    confusion: [
      "I didn't quite catch that. Could you clarify?",
      "I'm not sure I understand. Can you explain a bit more?",
      "Could you rephrase that for me?",
      "I want to make sure I help you correctly. What exactly do you need?",
      "Let me make sure I understand what you're looking for...",
      "Hmm, I'm a bit confused. Can you help me understand?",
      "I want to give you the right info - can you clarify?",
      "Sorry, I didn't follow that. Could you try again?",
      "I'm not quite sure what you mean. Mind explaining?",
      "Let me make sure I get this right - what are you asking?",
      "I want to help properly - can you be more specific?",
      "Could you help me understand what you're looking for?"
    ],
    positive_confirmation: [
      "Perfect!", "Great!", "Excellent!", "Sounds good!", "Alright!", "Sure thing!", "Got it!",
      "Awesome!", "Fantastic!", "Nice!", "Cool!", "Wonderful!", "Brilliant!", "Amazing!",
      "That works!", "You bet!", "Absolutely!", "For sure!", "Right on!", "Sweet!", "Love it!"
    ],
    empathy: [
      "I totally understand your frustration",
      "That must be really annoying",
      "I can imagine how concerning this is",
      "I hear you - that sounds stressful",
      "I completely get why you'd be worried",
      "That's definitely frustrating to deal with",
      "I understand why you're concerned about this",
      "That would worry me too",
      "I can see why this is bothering you",
      "That's a completely valid concern"
    ],
    encouragement: [
      "Don't worry, we'll sort this out!",
      "No stress - I've got you covered!",
      "We'll get this resolved quickly!",
      "You're in good hands!",
      "This is totally manageable!",
      "No problem at all - I'll help!",
      "We'll have this fixed in no time!",
      "You came to the right place!",
      "I'll make this as easy as possible!",
      "Consider it handled!"
    ]
  };

  const categoryResponses = responses[queryType as keyof typeof responses] || responses.challan_inquiry;
  return categoryResponses[Math.floor(Math.random() * categoryResponses.length)];
}

// New function for dynamic personality injection
export function getRandomPersonalityTrait(): string {
  const traits = [
    "showing genuine concern for user's situation",
    "being particularly helpful and proactive", 
    "using friendly, encouraging language",
    "demonstrating patience and understanding",
    "being enthusiastic about helping solve problems",
    "showing empathy for user's concerns",
    "being reassuring and confidence-building",
    "using warm, conversational tone",
    "being supportive and non-judgmental"
  ];

  return traits[Math.floor(Math.random() * traits.length)];
}

// Function to add natural conversation flow
export function addConversationFlow(baseResponse: string, context?: any): string {
  const contextAwareConnectors = [
    context?.userName ? `By the way ${context.userName}, ` : "By the way, ",
    context?.hasUrgentIssue ? "More importantly, " : "Also, ",
    context?.isReturnUser ? "Since we spoke before, " : "Oh, and ",
    context?.hasMultipleIssues ? "Plus, " : "Additionally, ",
    context?.needsAttention ? "Just so you know, " : "Quick note - ",
    context?.hasGoodHistory ? "Given your good payment record, " : "One more thing - "
  ];

  const contextAwareEndings = [
    context?.hasUnpaidFines ? " Want to take care of those fines now?" : " Let me know if you need anything else!",
    context?.hasDisputes ? " I'll keep you updated on your dispute status!" : " Feel free to ask if you have questions!",
    context?.isFirstTime ? " I'm here to guide you through everything!" : " I'm here if you need more help!",
    context?.hasUrgentAction ? " Should we handle that right away?" : " Just give me a shout if you need assistance!",
    context?.paymentDue ? " The due date is coming up soon!" : " Don't hesitate to reach out if needed!",
    context?.allResolved ? " Everything looks good on your account!" : " Happy to help anytime!"
  ];

  // Use context-aware connectors and endings
  let enhanced = baseResponse;

  if (Math.random() > 0.7) {
    const connector = contextAwareConnectors[Math.floor(Math.random() * contextAwareConnectors.length)];
    enhanced = connector + enhanced.charAt(0).toLowerCase() + enhanced.slice(1);
  }

  if (Math.random() > 0.6) {
    const ending = contextAwareEndings[Math.floor(Math.random() * contextAwareEndings.length)];
    enhanced += ending;
  }

  return enhanced;
}

// New function for immediate context-driven responses
export function generateContextualResponse(userContext: any, messageType: string): string {
  const { 
    userName = 'there', 
    vehicleCount = 0, 
    unpaidChallans = 0, 
    disputedChallans = 0, 
    primaryVehicle = 'vehicle', 
    totalAmount = 0 
  } = userContext || {};

  const contextualResponses = {
    greeting: [
      `Hi ${userName}! I can see your ${primaryVehicle} has ${unpaidChallans > 0 ? `${unpaidChallans} unpaid fine(s)` : 'no pending issues'}. What would you like to handle?`,
      `Hello ${userName}! You've got ${vehicleCount} vehicle(s) registered and ${unpaidChallans > 0 ? `PKR ${totalAmount} in pending fines` : 'everything looks clear'}. How can I help?`,
      `Hey ${userName}! Quick check - your account shows ${disputedChallans > 0 ? `${disputedChallans} active dispute(s)` : 'no active disputes'}. What brings you here today?`
    ],

    general_inquiry: [
      `Looking at your ${vehicleCount} vehicle(s), I can see ${unpaidChallans > 0 ? `you have ${unpaidChallans} unpaid challan(s) totaling PKR ${totalAmount}` : 'everything is up to date'}. What specific information do you need?`,
      `Your ${primaryVehicle} ${unpaidChallans > 0 ? `has a PKR ${totalAmount} fine pending` : 'shows no pending issues'}. What would you like to know?`
    ],

    payment_context: [
      unpaidChallans > 0 ? `I can see you have PKR ${totalAmount} in unpaid fines across ${unpaidChallans} challan(s). Ready to pay these now?` : `All your fines are paid up! Is this about a new challan?`,
      unpaidChallans > 1 ? `You've got ${unpaidChallans} unpaid challans totaling PKR ${totalAmount}. Want to pay them all together or one by one?` : `Your ${primaryVehicle} has a PKR ${totalAmount} fine. Shall we process the payment?`
    ]
  };

  const responses = contextualResponses[messageType as keyof typeof contextualResponses] || contextualResponses.general_inquiry;
  return responses[Math.floor(Math.random() * responses.length)];
}

export function getVariedResponse(baseMessage: string, context?: any): string {
  const variations = {
    "checking": ["Let me check", "I'm looking", "Give me a moment", "Let me see", "Checking now"],
    "found": ["I found", "I can see", "Here's what I see", "I located", "I've got"],
    "helping": ["I'll help you", "Let me assist", "I can help", "I'm here to help", "Let me guide you"],
    "confirming": ["Is this correct?", "Does this look right?", "Is this what you expected?", "Sound right?", "All good?"]
  };

  // Simple variation logic - in a real implementation, this would be more sophisticated
  return baseMessage;
}

export function getPaymentValidationMessage(challan: any, userMessage: string): string {
  if (challan.paid) {
    const paymentDate = challan.createdAt ? new Date(challan.createdAt).toLocaleDateString('en-GB') : '';

    return `Payment confirmed! The fine is marked as paid and no further action is required. You won't receive additional notifications for this challan.

Challan ${challan.challanNo} details:
✅ Status: PAID
💰 Amount: PKR ${challan.penalty}
${paymentDate ? `📅 Payment date: ${paymentDate}` : ''}

No need to pay again. If you have any other challans, I'm happy to help with those!`;
  }
  return "";
}

export function getDisputeValidationMessage(challan: any, userMessage: string): string {
  if (challan.disputeRaised) {
    const disputeDate = challan.disputeDate ? new Date(challan.disputeDate).toLocaleDateString('en-GB') : '';

    let message = `I understand you want to raise a dispute. However, you already submitted a dispute for challan number ${challan.challanNo}`;
    if (disputeDate) message += ` on ${disputeDate}`;

    if (challan.disputeStatus) {
      const statusText = {
        pending: "Your dispute is currently under review - the decision may take a few days",
        approved: "Great news! Your dispute has been approved",
        rejected: "Unfortunately, your dispute has been rejected"
      };
      message += `\n\n📋 Current Status: ${statusText[challan.disputeStatus as keyof typeof statusText] || challan.disputeStatus}`;
    }

    if (challan.disputeStatus === 'pending') {
      message += `\n\nPlease be patient, this usually takes 7-15 days to resolve.`;
    } else if (challan.disputeStatus === 'rejected') {
      message += `\n\nIf you have new evidence, you can create a new case.`;
    }

    message += `\n\nYou cannot raise another dispute for the same challan.`;
    return message;
  }
  return "";
}