
import { supabase } from '@/integrations/supabase/client';
import type { 
  RCMApiConfig,
  RCMVehicle,
  RCMLocation,
  RCMBookingRequest,
  RCMBookingResponse,
  RCMAvailabilityRequest,
  RCMStep1Response,
  RCMConfigInit,
  RCMStep2Request,
  RCMStep2Response,
  RCMStep3Request,
  RCMStep3Response,
  RCMPaymentRequest,
  RCMPaymentResponse,
  RCMBookingInfoRequest,
  RCMBookingInfoResponse
} from './rcm-api-types';

// API Configuration - uses Supabase Edge Function proxy to avoid CORS
const SUPABASE_PROJECT_ID = import.meta.env.VITE_SUPABASE_PROJECT_ID || "jlwvqbrtdzwrcwelyylv";
const RCM_PROXY_URL = `https://${SUPABASE_PROJECT_ID}.supabase.co/functions/v1/rcm-proxy`;

// Booking and payment writes go to a separate validated function; the proxy only reads.
const RCM_CHECKOUT_URL = `https://${SUPABASE_PROJECT_ID}.supabase.co/functions/v1/rcm-checkout`;
const CHECKOUT_WRITES = new Set(['booking', 'createdpspayment', 'getdpspayment', 'confirmpayment']);
const TOKEN_STORE = 'rcm-checkout-tokens';
// The token proves this browser created the reservation, so it can view and pay it without signing in.
function checkoutTokens(): Record<string, string> {
  try {
    const all = JSON.parse(localStorage.getItem(TOKEN_STORE) || '{}') as Record<string, string>;
    return Object.fromEntries(Object.entries(all).filter(([, token]) => Number(String(token).split('.')[0]) > Date.now()));
  } catch { return {}; }
}
export function rememberCheckoutToken(reference: unknown, token: unknown) {
  if (typeof reference !== 'string' || typeof token !== 'string' || !reference) return;
  try { localStorage.setItem(TOKEN_STORE, JSON.stringify({ ...checkoutTokens(), [reference]: token })); } catch { /* storage unavailable: checkout continues in this page only */ }
}

const STEP1_CACHE_MS = 5 * 60 * 1000;
const DEFAULT_CONFIG: RCMApiConfig = { apiUrl: RCM_PROXY_URL };

// Older vehicle links can carry ISO dates, while RCM only accepts dd/MM/yyyy or dd/MMM/yyyy.
// Normalise at the single client boundary so every search, quote and booking path behaves alike.
export function normalizeRcmRequestDates(body?: Record<string, any> | null) {
  if (!body) return body;
  const normalized = { ...body };
  for (const key of ['pickupdate', 'dropoffdate']) {
    const value = normalized[key];
    if (typeof value !== 'string') continue;
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (iso) normalized[key] = `${iso[3]}/${iso[2]}/${iso[1]}`;
  }
  return normalized;
}

class RCMApiClient {
  config: RCMApiConfig;
  private initialized: boolean = false;
  private useMockData: boolean = false;
  private apiConnectionFailed: boolean = false;
  private lastRequestDetails: {
    url?: string;
    method?: string;
    headers?: Record<string, string>;
    body?: any;
    timestamp?: string;
    response?: any;
    error?: string;
  } = {};

  constructor(config: RCMApiConfig) {
    this.config = {
      ...config,
      apiUrl: config.apiUrl.replace(/\/$/, '')
    };
  }

  initialize(config: RCMConfigInit): void {
    this.config.apiUrl = RCM_PROXY_URL;
    if (config.useMockData !== undefined) this.useMockData = config.useMockData;
    
    this.initialized = true;
    
    console.log('RCM API initialized with config:', {
      apiUrl: this.config.apiUrl,
      useMockData: this.useMockData
    });
  }

  private ensureInitialized(): void {
    if (!this.initialized) {
      console.log('RCM API not explicitly initialized, using default config');
      this.initialized = true;
    }
  }

  shouldUseMockData(): boolean {
    return this.useMockData || this.apiConnectionFailed;
  }

  // Retries transient edge-runtime failures (502/503/504 or dropped
  // connections) so a brief Supabase outage doesn't break the page.
  private async fetchProxyWithRetry(method: string, requestBody: any, maxAttempts = 4): Promise<Response> {
    const reference = typeof requestBody?.reservationref === 'string' ? requestBody.reservationref.trim() : '';
    const token = reference ? checkoutTokens()[reference] : undefined;
    if (CHECKOUT_WRITES.has(requestBody?.method) || (requestBody?.method === 'bookinginfo' && token)) {
      // Sent once: a booking or payment write is never repeated after an unclear answer.
      return fetch(RCM_CHECKOUT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: requestBody.method, body: requestBody, ...(token ? { token } : {}) }),
      });
    }
    const { data: { session } } = await supabase.auth.getSession();
    const authorization = session?.access_token;
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await fetch(RCM_PROXY_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authorization ? { Authorization: `Bearer ${authorization}` } : {}),
          },
          body: JSON.stringify({
            method: method,
            body: requestBody,
          }),
        });
        if (response.status === 429 || response.status === 502 || response.status === 503 || response.status === 504) {
          lastError = new Error(`Edge function returned ${response.status}`);
          console.warn(`Proxy returned ${response.status} (attempt ${attempt}/${maxAttempts})`);
          if (attempt < maxAttempts) {
            // Jitter spreads parallel page requests so they don't re-collide on RCM's rate limit.
            await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1) + Math.random() * 1000));
            continue;
          }
        }
        return response;
      } catch (err) {
        lastError = err;
        console.warn(`Proxy request failed (attempt ${attempt}/${maxAttempts}):`, err);
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
          continue;
        }
        throw err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Proxy request failed after retries');
  }

  getLastRequestDetails() {
    return this.lastRequestDetails;
  }

  async request<T>(method: string, requestMethod: string, body?: any): Promise<T> {
    this.ensureInitialized();

    // If mock mode is enabled, don't make actual API calls
    if (this.useMockData) {
      console.log(`[MOCK MODE] Skipping actual API request for ${method} - ${requestMethod}`);
      this.lastRequestDetails = {
        url: "mock://api.example.com",
        method,
        timestamp: new Date().toISOString(),
        error: "Using mock data mode"
      };
      
      // Return mock response based on the request method
      if (requestMethod === "step1") {
        return {
          status: "OK",
          results: {
            locations: [
              { id: "1", location: "Mock Location 1", address: "123 Mock St", city: "Mock City" },
              { id: "2", location: "Mock Location 2", address: "456 Test Ave", city: "Test Town" }
            ],
            driverages: [
              { id: 1, driverage: "18-24", isdefault: false },
              { id: 2, driverage: "25+", isdefault: true }
            ],
            categorytypes: [
              { id: 1, vehiclecategorytype: "Economy" },
              { id: 2, vehiclecategorytype: "Luxury" }
            ],
            officetimes: []
          }
        } as unknown as T;
      }
      
      return {} as T;
    }

    const requestStartTime = new Date();
    const requestDetails = {
      timestamp: requestStartTime.toISOString(),
      method,
      requestMethod
    };
    
    try {
      console.log(`Making RCM API request via proxy for method ${requestMethod}`);
      console.log(`Request time: ${requestStartTime.toISOString()}`);
      
      const requestBody = { ...normalizeRcmRequestDates(body), method: requestMethod };
      
      // Store request details for diagnostics
      this.lastRequestDetails = {
        url: RCM_PROXY_URL,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
        timestamp: requestStartTime.toISOString()
      };
      
      const fetchStartTime = Date.now();
      // Retry transient edge-runtime failures (502/503/504 or network blips)
      // so a brief Supabase outage doesn't break the page for customers.
      const response = await this.fetchProxyWithRetry(method, requestBody);
      const fetchEndTime = Date.now();
      
      console.log(`Fetch completed in ${fetchEndTime - fetchStartTime}ms`);

      const contentType = response.headers.get("content-type") || "";
      const status = response.status;
      const statusText = response.statusText;
      
      console.log(`Response status: ${status} ${statusText}, Content-Type: ${contentType}`);
      
      // Log all response headers for debugging
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });
      console.log('Response headers:', responseHeaders);
      
      // Clone response to avoid consuming it
      const responseClone = response.clone();
      const textResponse = await responseClone.text();
      
      if (contentType.includes("text/html")) {
        console.error("Received HTML instead of JSON. This likely indicates a proxy configuration issue or CORS problem.");
        console.error("Content type:", contentType);
        
        // Add more detailed logging for HTML responses
        console.error("HTML response preview:", textResponse.substring(0, 500));
        
        // Try to extract useful information from HTML
        const errorMessage = this.extractMessageFromHtml(textResponse);
        if (errorMessage) {
          console.error("Extracted message from HTML:", errorMessage);
        }
        
        // Save error details
        this.lastRequestDetails.error = `Received HTML instead of JSON. Status: ${status} ${statusText}`;
        this.lastRequestDetails.response = {
          status,
          statusText,
          contentType,
          htmlPreview: textResponse.substring(0, 500),
          extractedMessage: errorMessage
        };
        
        // Flag API connection as failed
        this.apiConnectionFailed = true;
        
        throw new Error(`Invalid API response format - received HTML instead of JSON. Status: ${status} ${statusText}`);
      }

      let jsonResponse: any;
      try {
        // Try to parse as JSON
        jsonResponse = JSON.parse(textResponse);
      } catch {
        this.lastRequestDetails.error = 'Invalid JSON returned by the booking service';
        this.apiConnectionFailed = true;
        throw new Error('The booking service returned an invalid response. Please try again.');
      }

      this.lastRequestDetails.response = jsonResponse;
      if (!response.ok || jsonResponse.status === "ERR") {
        this.lastRequestDetails.error = jsonResponse.error || 'Unknown API error';
        throw new Error(jsonResponse.error || 'Unknown API error');
      }
      this.apiConnectionFailed = false;
      if (requestMethod === 'booking') rememberCheckoutToken(jsonResponse.results?.reservationref, jsonResponse.checkout_token);
      return jsonResponse;
    } catch (error) {
      // Transient outages are retried and handled by callers; warn instead of
      // error so a brief backend blip doesn't surface as a page crash.
      console.warn('RCM API request failed:', error);
      
      if (!this.lastRequestDetails.error) {
        this.lastRequestDetails.error = error instanceof Error ? error.message : String(error);
      }
      
      // Flag API connection as failed
      this.apiConnectionFailed = true;
      
      throw error;
    }
  }
  
  // Helper function to extract meaningful message from HTML response
  private extractMessageFromHtml(html: string): string | null {
    try {
      // Look for title tag
      const titleMatch = html.match(/<title>(.*?)<\/title>/i);
      if (titleMatch && titleMatch[1] && !titleMatch[1].toLowerCase().includes('document')) {
        return `Page title: ${titleMatch[1]}`;
      }
      
      // Look for common error messages in the body
      const errorMatches = [
        { pattern: /access denied|forbidden|403/i, message: 'Access denied or forbidden' },
        { pattern: /not found|404/i, message: 'Resource not found' },
        { pattern: /server error|500/i, message: 'Server error' },
        { pattern: /maintenance|down for maintenance/i, message: 'Service under maintenance' },
        { pattern: /invalid signature|authentication failed/i, message: 'Authentication failed' }
      ];
      
      for (const matcher of errorMatches) {
        if (matcher.pattern.test(html)) {
          return matcher.message;
        }
      }
      
      return null;
    } catch (e) {
      console.error('Error extracting message from HTML:', e);
      return null;
    }
  }

  // Branch setup rarely changes: every part of a page shares one request, so a page load
  // no longer sends a burst of identical calls that trips RCM's rate limit.
  private step1Cache: { at: number; promise: Promise<RCMStep1Response> } | null = null;
  async getStep1(): Promise<RCMStep1Response> {
    if (this.useMockData) return this.request<RCMStep1Response>('POST', 'step1');
    const cached = this.step1Cache;
    if (cached && Date.now() - cached.at < STEP1_CACHE_MS) return cached.promise;
    const promise = this.request<RCMStep1Response>('POST', 'step1');
    const entry = { at: Date.now(), promise };
    this.step1Cache = entry;
    promise.catch(() => { if (this.step1Cache === entry) this.step1Cache = null; });
    return promise;
  }

  async getLocations(): Promise<RCMLocation[]> {
    const step1Data = await this.getStep1();
    if (step1Data.status === "OK" && step1Data.results?.locations) {
      return step1Data.results.locations.map(loc => ({
        id: String(loc.id),
        name: loc.location,
        address: loc.address || "",
        city: loc.city || "",
        state: loc.state || "",
        country: loc.country || "",
        postcode: loc.postcode || "",
        latitude: loc.latitude || 0,
        longitude: loc.longitude || 0
      }));
    }
    throw new Error("Failed to retrieve locations");
  }

  async getAvailableVehicles(params: RCMAvailabilityRequest): Promise<RCMVehicle[]> {
    return this.request<RCMVehicle[]>('POST', 'vehicles/available', params);
  }

  async getVehicleById(vehicleId: string): Promise<RCMVehicle> {
    return this.request<RCMVehicle>('POST', 'vehicles/details', { id: vehicleId });
  }

  async createBooking(bookingData: RCMBookingRequest): Promise<RCMBookingResponse> {

    return this.request<RCMBookingResponse>('POST', 'booking', bookingData);
  }

  async createPaymentSession(paymentData: RCMPaymentRequest): Promise<RCMPaymentResponse> {

    return this.request<RCMPaymentResponse>('POST', 'createdpspayment', paymentData);
  }

  async getStep2(params: RCMStep2Request): Promise<RCMStep2Response> {
    console.log('Fetching Step2 data with params:', params);
    return this.request<RCMStep2Response>('POST', 'step2', params);
  }

  async getStep3(params: RCMStep3Request): Promise<RCMStep3Response> {
    console.log('Fetching Step3 data with params:', params);
    return this.request<RCMStep3Response>('POST', 'step3', params);
  }

  async getBookingInfoByReservationNo(reservationNo: string, lastName?: string): Promise<RCMBookingInfoResponse> {
    console.log('Fetching booking info for reservation number:', reservationNo);
    const params: Record<string, string> = { reservationno: reservationNo };
    if (lastName) params.lastname = lastName;
    return this.request<RCMBookingInfoResponse>('POST', 'bookinginfo', params);
  }

  async getBookingInfoByReference(reservationRef: string): Promise<RCMBookingInfoResponse> {
    console.log('Fetching booking info for reservation reference:', reservationRef);
    const params: RCMBookingInfoRequest = { reservationref: reservationRef };
    return this.request<RCMBookingInfoResponse>('POST', 'bookinginfo', params);
  }

  async getBookingInfo(reservationNo: string, lastName?: string): Promise<RCMBookingInfoResponse> {
    return this.getBookingInfoByReservationNo(reservationNo, lastName);
  }
}

export const rcmApi = new RCMApiClient(DEFAULT_CONFIG);
