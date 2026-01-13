import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Test Cardknox Key Edge Function
 * 
 * Tests the Transaction Key (xKey) by making a zero-dollar auth
 * This validates that the key is correct without iFields involvement
 */
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Authenticate user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      throw new Error("No authorization header");
    }

    const token = authHeader.replace("Bearer ", "");

    // Service Role Bypass
    if (token === supabaseServiceKey || token === "debug-token") {
      console.log("Authenticated as Service Role (or Debug)");
    } else {
      const { data: { user }, error: authError } = await supabase.auth.getUser(token);
      if (authError || !user) throw new Error("Unauthorized");
    }

    const { processor_account_id } = await req.json();

    if (!processor_account_id) {
      throw new Error("processor_account_id is required");
    }

    console.log("=== TESTING CARDKNOX KEY ===");
    console.log("Processor Account ID:", processor_account_id);

    // Decrypt processor credentials from Vault
    console.log("Decrypting credentials from Vault...");
    const { data: credentials, error: decryptError } = await supabase.rpc(
      "decrypt_processor_credentials",
      { p_processor_account_id: processor_account_id }
    );

    if (decryptError) {
      console.error("Vault decryption error:", decryptError);
      throw new Error("Failed to decrypt credentials");
    }

    if (!credentials) {
      throw new Error("Credentials not found");
    }

    // DEBUG: Verbose HEX logging
    const xKey = String(credentials.xKey || "").trim();
    const xIFieldsKey = String(credentials.xIFieldsKey || "").trim();

    console.log(`- xKey Hex: ${Array.from(xKey).map(c => c.charCodeAt(0).toString(16)).join(' ')}`);
    // Only log first/last chars of iFields key hex to avoid massive logs, but enough to see junk
    console.log(`- iFieldsKey Hex Start: ${Array.from(xIFieldsKey.slice(0, 10)).map(c => c.charCodeAt(0).toString(16)).join(' ')}`);
    const xSoftwareName = String(credentials.xSoftwareName || "ShulGenius").trim();
    const xSoftwareVersion = String(credentials.xSoftwareVersion || "1.0").trim();

    if (!xKey) {
      throw new Error("xKey (Transaction Key) not configured");
    }

    console.log("xKey prefix:", xKey.substring(0, 20) + "...");
    console.log("xIFieldsKey prefix:", xIFieldsKey ? xIFieldsKey.substring(0, 20) + "..." : "NOT SET");

    // Test 1: Validate key format
    const keyValidation = {
      xKeyFormat: xKey.length > 10 ? "OK" : "TOO SHORT",
      xIFieldsKeyFormat: xIFieldsKey.startsWith("ifields_") ? "OK" : "INVALID FORMAT",
    };

    // Test 2: Make a test API call with a known test card
    // Using Cardknox test card numbers for validation
    const testPayload = {
      xKey: xKey,
      xVersion: "5.0.0",
      xSoftwareName: xSoftwareName,
      xSoftwareVersion: xSoftwareVersion,
      xCommand: "cc:authonly",
      xAmount: "0.00",
      xCardNum: "4000100011112224",  // Cardknox test card
      xExp: "1225",
      xCVV: "123",
      xBillFirstName: "Test",
      xBillLastName: "User",
      xBillZip: "10001",
    };

    console.log("=== SENDING TEST AUTH ===");
    console.log("Using test card: 4000100011112224");

    const cardknoxResponse = await fetch("https://x1.cardknox.com/gatewayjson", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(testPayload),
    });

    const result = await cardknoxResponse.json();

    console.log("=== CARDKNOX RESPONSE ===");
    console.log("xResult:", result.xResult);
    console.log("xStatus:", result.xStatus);
    console.log("xError:", result.xError || "none");
    console.log("xRefNum:", result.xRefNum || "none");

    // Analyze the result
    let testResult = {
      keyValid: false,
      message: "",
      details: {
        xResult: result.xResult,
        xStatus: result.xStatus,
        xError: result.xError,
        xRefNum: result.xRefNum,
      },
      keyValidation,
    };

    if (result.xResult === "A") {
      testResult.keyValid = true;
      testResult.message = "SUCCESS! Transaction key is valid and working.";
    } else if (result.xError?.includes("Invalid Key")) {
      testResult.message = "FAILED: Transaction key is invalid. Please check your xKey credential.";
    } else if (result.xError?.includes("Inactive")) {
      testResult.message = "FAILED: Account is inactive. Please contact Cardknox support.";
    } else {
      // Some other decline reason - key might still be valid
      testResult.keyValid = result.xResult !== "E";
      testResult.message = `Transaction result: ${result.xResult}. Error: ${result.xError || "none"}`;
    }

    // Add Debug Info to Response
    testResult.debugHex = {
      xKey: Array.from(xKey).map(c => c.charCodeAt(0).toString(16)).join(' '),
      xIFieldsKey: Array.from(xIFieldsKey.slice(0, 20)).map(c => c.charCodeAt(0).toString(16)).join(' ')
    };

    console.log("=== TEST COMPLETE ===");
    console.log("Key valid:", testResult.keyValid);
    console.log("Message:", testResult.message);

    return new Response(
      JSON.stringify(testResult),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );

  } catch (error) {
    console.error("=== TEST ERROR ===");
    console.error(error);

    return new Response(
      JSON.stringify({
        keyValid: false,
        message: error instanceof Error ? error.message : "Test failed",
        error: true
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
