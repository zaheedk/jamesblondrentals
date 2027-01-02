export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      additional_drivers: {
        Row: {
          address: string | null
          city: string | null
          country: string | null
          created_at: string
          dob: string | null
          email: string | null
          first_name: string
          id: string
          last_name: string
          licence_back_path: string | null
          licence_front_path: string | null
          license_country: string | null
          license_expiry: string | null
          license_number: string | null
          phone: string | null
          postcode: string | null
          suburb: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          dob?: string | null
          email?: string | null
          first_name: string
          id?: string
          last_name: string
          licence_back_path?: string | null
          licence_front_path?: string | null
          license_country?: string | null
          license_expiry?: string | null
          license_number?: string | null
          phone?: string | null
          postcode?: string | null
          suburb?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          dob?: string | null
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          licence_back_path?: string | null
          licence_front_path?: string | null
          license_country?: string | null
          license_expiry?: string | null
          license_number?: string | null
          phone?: string | null
          postcode?: string | null
          suburb?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agent_api_log: {
        Row: {
          api_key_prefix: string | null
          broker_id: string | null
          created_at: string
          duration_ms: number | null
          error: string | null
          id: string
          method: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          api_key_prefix?: string | null
          broker_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error?: string | null
          id?: string
          method?: string | null
          status: string
        }
        Update: {
          api_key_prefix?: string | null
          broker_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error?: string | null
          id?: string
          method?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_api_log_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "agent_brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_api_samples: {
        Row: {
          captured_at: string
          method: string
          request: Json | null
          response: Json | null
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          method: string
          request?: Json | null
          response?: Json | null
        }
        Update: {
          captured_at?: string
          method?: string
          request?: Json | null
          response?: Json | null
        }
        Relationships: []
      }
      agent_brokers: {
        Row: {
          active: boolean
          api_backend: string
          api_key: string
          created_at: string
          id: string
          jb_test_enabled: boolean
          name: string
          rate_limit_per_min: number
          rcm_credential_ref: string
          shared_secret: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          api_backend?: string
          api_key: string
          created_at?: string
          id?: string
          jb_test_enabled?: boolean
          name: string
          rate_limit_per_min?: number
          rcm_credential_ref: string
          shared_secret: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          api_backend?: string
          api_key?: string
          created_at?: string
          id?: string
          jb_test_enabled?: boolean
          name?: string
          rate_limit_per_min?: number
          rcm_credential_ref?: string
          shared_secret?: string
          updated_at?: string
        }
        Relationships: []
      }
      blog_articles: {
        Row: {
          author: string
          category: string
          content: string
          created_at: string
          excerpt: string
          id: string
          image_url: string | null
          meta_description: string | null
          meta_title: string | null
          page_title: string | null
          published: boolean
          read_time: string
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author?: string
          category?: string
          content: string
          created_at?: string
          excerpt: string
          id?: string
          image_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          page_title?: string | null
          published?: boolean
          read_time?: string
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          author?: string
          category?: string
          content?: string
          created_at?: string
          excerpt?: string
          id?: string
          image_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          page_title?: string | null
          published?: boolean
          read_time?: string
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_additional_drivers: {
        Row: {
          booking_id: string
          created_at: string
          driver_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          driver_id: string
          id?: string
          user_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          driver_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_additional_drivers_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_additional_drivers_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "additional_drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_agencies: {
        Row: {
          api_backend: string
          api_bookings: string
          code: string
          collects: string[]
          commission_rate: number
          commission_type: string
          created_at: string
          discount_name: string
          discount_rate: number | null
          id: string
          inactive: boolean
          name: string
          rate_type: string
          updated_at: string
          wholesale: boolean
        }
        ComputedFields: never
        Insert: {
          api_backend?: string
          api_bookings?: string
          code: string
          collects?: string[]
          commission_rate?: number
          commission_type?: string
          created_at?: string
          discount_name?: string
          discount_rate?: number | null
          id?: string
          inactive?: boolean
          name: string
          rate_type?: string
          updated_at?: string
          wholesale?: boolean
        }
        Update: {
          api_backend?: string
          api_bookings?: string
          code?: string
          collects?: string[]
          commission_rate?: number
          commission_type?: string
          created_at?: string
          discount_name?: string
          discount_rate?: number | null
          id?: string
          inactive?: boolean
          name?: string
          rate_type?: string
          updated_at?: string
          wholesale?: boolean
        }
        Relationships: []
      }
      booking_agreements: {
        Row: {
          additional_driver_signature: string | null
          created_at: string
          hirer_signature: string
          reservation_id: string
          signed_at: string
          signed_by: string
          signed_by_name: string
          snapshot: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          additional_driver_signature?: string | null
          created_at?: string
          hirer_signature: string
          reservation_id: string
          signed_at?: string
          signed_by: string
          signed_by_name: string
          snapshot: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          additional_driver_signature?: string | null
          created_at?: string
          hirer_signature?: string
          reservation_id?: string
          signed_at?: string
          signed_by?: string
          signed_by_name?: string
          snapshot?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_agreements_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "booking_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_broker_contracts: {
        Row: {
          created_at: string
          method: string
          response: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          method: string
          response: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          method?: string
          response?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      booking_broker_reservations: {
        Row: {
          agent_collected_amount: number
          agent_reference: string
          broker_id: string
          created_at: string
          id: string
          interim_id: string
          payload: NonNullable<Json>
          quote: NonNullable<Json>
          request_hash: string
          reservation_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_collected_amount?: number
          agent_reference: string
          broker_id: string
          created_at?: string
          id?: string
          interim_id: string
          payload: NonNullable<Json>
          quote: NonNullable<Json>
          request_hash: string
          reservation_id: string
          updated_at?: string
        }
        Update: {
          agent_collected_amount?: number
          agent_reference?: string
          broker_id?: string
          created_at?: string
          id?: string
          interim_id?: string
          payload?: NonNullable<Json>
          quote?: NonNullable<Json>
          request_hash?: string
          reservation_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_broker_reservations_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "agent_brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_broker_reservations_interim_id_fkey"
            columns: ["interim_id"]
            isOneToOne: true
            referencedRelation: "interim_reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_broker_reservations_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "booking_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_card_links: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          id: string
          reservation_id: string
          sent_to: string
          token_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string
          id?: string
          reservation_id: string
          sent_to: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          reservation_id?: string
          sent_to?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_card_links_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "booking_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_category_settings: {
        Row: {
          adults: number | null
          category_id: string
          children: number | null
          created_at: string
          emission_rate: number | null
          friendly_description: string
          image_reference: string
          large_cases: number | null
          minimum_age: number | null
          renting: boolean
          small_cases: number | null
          sort_order: string
          type_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adults?: number | null
          category_id: string
          children?: number | null
          created_at?: string
          emission_rate?: number | null
          friendly_description?: string
          image_reference?: string
          large_cases?: number | null
          minimum_age?: number | null
          renting?: boolean
          small_cases?: number | null
          sort_order?: string
          type_id: string
          updated_at?: string
        }
        Update: {
          adults?: number | null
          category_id?: string
          children?: number | null
          created_at?: string
          emission_rate?: number | null
          friendly_description?: string
          image_reference?: string
          large_cases?: number | null
          minimum_age?: number | null
          renting?: boolean
          small_cases?: number | null
          sort_order?: string
          type_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_category_settings_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: true
            referencedRelation: "vehicle_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_category_settings_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "booking_category_types"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_category_types: {
        Row: {
          created_at: string
          id: string
          name: string
          plate_type: string
          rate_basis: string
          sort_order: string
          toll_vehicle_description: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          plate_type?: string
          rate_basis?: string
          sort_order?: string
          toll_vehicle_description?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          plate_type?: string
          rate_basis?: string
          sort_order?: string
          toll_vehicle_description?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_company_settings: {
        Row: {
          address: string
          banner_image: string
          brand_enabled: boolean
          brand_logo: string
          business_registration: string
          cc_email: string
          city: string
          company_name: string
          country: string
          created_at: string
          currency: string
          email: string
          fax: string
          free_phone: string
          id: string
          insurance_hires: boolean
          licence_number: string
          map_url: string
          mobile: string
          notes: string
          payment_details: string
          phone: string
          postcode: string
          privacy_url: string
          region: string
          slogan: string
          suburb: string
          terms_url: string
          trading_name: string
          updated_at: string
          web_colour: string
          website: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          banner_image?: string
          brand_enabled?: boolean
          brand_logo?: string
          business_registration?: string
          cc_email?: string
          city?: string
          company_name?: string
          country?: string
          created_at?: string
          currency?: string
          email?: string
          fax?: string
          free_phone?: string
          id?: string
          insurance_hires?: boolean
          licence_number?: string
          map_url?: string
          mobile?: string
          notes?: string
          payment_details?: string
          phone?: string
          postcode?: string
          privacy_url?: string
          region?: string
          slogan?: string
          suburb?: string
          terms_url?: string
          trading_name?: string
          updated_at?: string
          web_colour?: string
          website?: string
        }
        Update: {
          address?: string
          banner_image?: string
          brand_enabled?: boolean
          brand_logo?: string
          business_registration?: string
          cc_email?: string
          city?: string
          company_name?: string
          country?: string
          created_at?: string
          currency?: string
          email?: string
          fax?: string
          free_phone?: string
          id?: string
          insurance_hires?: boolean
          licence_number?: string
          map_url?: string
          mobile?: string
          notes?: string
          payment_details?: string
          phone?: string
          postcode?: string
          privacy_url?: string
          region?: string
          slogan?: string
          suburb?: string
          terms_url?: string
          trading_name?: string
          updated_at?: string
          web_colour?: string
          website?: string
        }
        Relationships: []
      }
      booking_dashboard_revenue_snapshots: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          methodology: string
          snapshot_date: string
          source_files: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          id: string
          methodology: string
          snapshot_date: string
          source_files: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          methodology?: string
          snapshot_date?: string
          source_files?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      booking_defects: {
        Row: {
          actual: string
          area: string
          booking_reference: string
          created_at: string
          defect_number: number
          expected: string
          id: string
          reported_by: string
          reporter_name: string
          resolution: string
          resolved_at: string | null
          severity: string
          status: string
          steps: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual: string
          area?: string
          booking_reference?: string
          created_at?: string
          defect_number?: never
          expected?: string
          id?: string
          reported_by?: string
          reporter_name?: string
          resolution?: string
          resolved_at?: string | null
          severity?: string
          status?: string
          steps: string
          title: string
          updated_at?: string
        }
        Update: {
          actual?: string
          area?: string
          booking_reference?: string
          created_at?: string
          defect_number?: never
          expected?: string
          id?: string
          reported_by?: string
          reporter_name?: string
          resolution?: string
          resolved_at?: string | null
          severity?: string
          status?: string
          steps?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_feedback: {
        Row: {
          booking_reference: string | null
          created_at: string
          customer_email: string | null
          customer_name: string | null
          id: string
          rating: number
          suggestions: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_reference?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          id?: string
          rating: number
          suggestions?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          booking_reference?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          id?: string
          rating?: number
          suggestions?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      booking_location_settings: {
        Row: {
          address: string
          after_hours_fee: number | null
          after_hours_pickup: boolean
          airport_code: string
          allow_dropoff: boolean
          allow_pickup: boolean
          availability_location_id: string | null
          business_registration: string
          city: string
          company_name: string
          country: string
          created_at: string
          currency: string
          currency_symbol: string
          date_exceptions: NonNullable<Json>
          email: string
          flight_required: boolean
          free_phone: string
          licence_number: string
          location_id: string
          map_url: string
          master_location_id: string | null
          minimum_age: number | null
          mobile: string
          notes: string
          notice_hours: number
          payment_details: string
          phone: string
          postcode: string
          quote_valid_days: number
          region: string
          reservation_prefix: string
          same_day_cutoff: string | null
          timezone: string
          turnaround_hours: number | null
          unattended_return: boolean
          unattended_return_fee: number | null
          updated_at: string
          weekly_hours: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          address?: string
          after_hours_fee?: number | null
          after_hours_pickup?: boolean
          airport_code?: string
          allow_dropoff?: boolean
          allow_pickup?: boolean
          availability_location_id?: string | null
          business_registration?: string
          city?: string
          company_name?: string
          country?: string
          created_at?: string
          currency?: string
          currency_symbol?: string
          date_exceptions?: NonNullable<Json>
          email?: string
          flight_required?: boolean
          free_phone?: string
          licence_number?: string
          location_id: string
          map_url?: string
          master_location_id?: string | null
          minimum_age?: number | null
          mobile?: string
          notes?: string
          notice_hours?: number
          payment_details?: string
          phone?: string
          postcode?: string
          quote_valid_days?: number
          region?: string
          reservation_prefix?: string
          same_day_cutoff?: string | null
          timezone?: string
          turnaround_hours?: number | null
          unattended_return?: boolean
          unattended_return_fee?: number | null
          updated_at?: string
          weekly_hours?: NonNullable<Json>
        }
        Update: {
          address?: string
          after_hours_fee?: number | null
          after_hours_pickup?: boolean
          airport_code?: string
          allow_dropoff?: boolean
          allow_pickup?: boolean
          availability_location_id?: string | null
          business_registration?: string
          city?: string
          company_name?: string
          country?: string
          created_at?: string
          currency?: string
          currency_symbol?: string
          date_exceptions?: NonNullable<Json>
          email?: string
          flight_required?: boolean
          free_phone?: string
          licence_number?: string
          location_id?: string
          map_url?: string
          master_location_id?: string | null
          minimum_age?: number | null
          mobile?: string
          notes?: string
          notice_hours?: number
          payment_details?: string
          phone?: string
          postcode?: string
          quote_valid_days?: number
          region?: string
          reservation_prefix?: string
          same_day_cutoff?: string | null
          timezone?: string
          turnaround_hours?: number | null
          unattended_return?: boolean
          unattended_return_fee?: number | null
          updated_at?: string
          weekly_hours?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "booking_location_settings_availability_location_id_fkey"
            columns: ["availability_location_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_location_settings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_location_settings_master_location_id_fkey"
            columns: ["master_location_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_payment_method_secrets: {
        Row: {
          created_at: string
          payment_method_id: string
          provider: string
          provider_consent_id: string | null
          provider_customer_id: string | null
          provider_reference: string | null
          provider_session_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          payment_method_id: string
          provider: string
          provider_consent_id?: string | null
          provider_customer_id?: string | null
          provider_reference?: string | null
          provider_session_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          payment_method_id?: string
          provider?: string
          provider_consent_id?: string | null
          provider_customer_id?: string | null
          provider_reference?: string | null
          provider_session_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_payment_method_secrets_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: true
            referencedRelation: "booking_payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_payment_methods: {
        Row: {
          card_brand: string | null
          card_expiry_month: number | null
          card_expiry_year: number | null
          card_last4: string | null
          card_link_id: string | null
          consent_confirmed_at: string
          created_at: string
          created_by: string
          customer_id: string | null
          failure_reason: string | null
          id: string
          provider: string
          reservation_id: string
          status: string
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          card_brand?: string | null
          card_expiry_month?: number | null
          card_expiry_year?: number | null
          card_last4?: string | null
          card_link_id?: string | null
          consent_confirmed_at: string
          created_at?: string
          created_by: string
          customer_id?: string | null
          failure_reason?: string | null
          id?: string
          provider: string
          reservation_id: string
          status?: string
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          card_brand?: string | null
          card_expiry_month?: number | null
          card_expiry_year?: number | null
          card_last4?: string | null
          card_link_id?: string | null
          consent_confirmed_at?: string
          created_at?: string
          created_by?: string
          customer_id?: string | null
          failure_reason?: string | null
          id?: string
          provider?: string
          reservation_id?: string
          status?: string
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_payment_methods_card_link_id_fkey"
            columns: ["card_link_id"]
            isOneToOne: false
            referencedRelation: "booking_card_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_payment_methods_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_payment_methods_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "booking_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_payment_operation_secrets: {
        Row: {
          created_at: string
          hosted_url: string | null
          operation_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hosted_url?: string | null
          operation_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          hosted_url?: string | null
          operation_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_payment_operation_secrets_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "booking_payment_operations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_payment_operations: {
        Row: {
          amount: number
          booking_id: string | null
          card_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          failure_reason: string | null
          id: string
          interim_id: string | null
          kind: string
          merchant_reference: string
          parent_id: string | null
          provider_reference: string | null
          rcm_payment_error: string | null
          rcm_payment_status: string
          reason: string
          request_id: string
          reservation_id: string | null
          status: string
          txn_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id?: string | null
          card_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          failure_reason?: string | null
          id?: string
          interim_id?: string | null
          kind: string
          merchant_reference: string
          parent_id?: string | null
          provider_reference?: string | null
          rcm_payment_error?: string | null
          rcm_payment_status?: string
          reason?: string
          request_id: string
          reservation_id?: string | null
          status?: string
          txn_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          booking_id?: string | null
          card_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          failure_reason?: string | null
          id?: string
          interim_id?: string | null
          kind?: string
          merchant_reference?: string
          parent_id?: string | null
          provider_reference?: string | null
          rcm_payment_error?: string | null
          rcm_payment_status?: string
          reason?: string
          request_id?: string
          reservation_id?: string | null
          status?: string
          txn_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_payment_operations_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_payment_operations_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "booking_payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_payment_operations_interim_id_fkey"
            columns: ["interim_id"]
            isOneToOne: false
            referencedRelation: "interim_reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_payment_operations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "booking_payment_operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_payment_operations_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "booking_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_rcm_financials: {
        Row: {
          agent_collected: number | null
          agent_commission: number | null
          booking_total: number | null
          created_at: string
          customer_name: string
          daily_rates: number | null
          days: number | null
          extra_fees: NonNullable<Json>
          extras_total: number | null
          insurance_total: number | null
          payments: NonNullable<Json>
          pickup_date: string | null
          pickup_location: string | null
          reservation_no: string
          return_date: string | null
          sales_tax: number | null
          source_file: string
          state_tax: number | null
          status: string
          total_rates: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_collected?: number | null
          agent_commission?: number | null
          booking_total?: number | null
          created_at?: string
          customer_name?: string
          daily_rates?: number | null
          days?: number | null
          extra_fees?: NonNullable<Json>
          extras_total?: number | null
          insurance_total?: number | null
          payments?: NonNullable<Json>
          pickup_date?: string | null
          pickup_location?: string | null
          reservation_no: string
          return_date?: string | null
          sales_tax?: number | null
          source_file: string
          state_tax?: number | null
          status: string
          total_rates?: number | null
          updated_at?: string
        }
        Update: {
          agent_collected?: number | null
          agent_commission?: number | null
          booking_total?: number | null
          created_at?: string
          customer_name?: string
          daily_rates?: number | null
          days?: number | null
          extra_fees?: NonNullable<Json>
          extras_total?: number | null
          insurance_total?: number | null
          payments?: NonNullable<Json>
          pickup_date?: string | null
          pickup_location?: string | null
          reservation_no?: string
          return_date?: string | null
          sales_tax?: number | null
          source_file?: string
          state_tax?: number | null
          status?: string
          total_rates?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      booking_reservation_history: {
        Row: {
          action: string
          changed_by: string | null
          created_at: string
          detail: NonNullable<Json>
          id: string
          reservation_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_by?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          reservation_id: string
        }
        Update: {
          action?: string
          changed_by?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          reservation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_reservation_history_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "booking_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_reservations: {
        Row: {
          additional_drivers: NonNullable<Json>
          agent_name: string
          agent_reference: string
          cancel_reason: string
          category_id: string
          created_at: string
          created_by: string | null
          customer_address: string
          customer_city: string
          customer_country: string
          customer_dob: string | null
          customer_email: string
          customer_first_name: string
          customer_id: string | null
          customer_last_name: string
          customer_mobile: string
          customer_phone: string
          customer_postcode: string
          customer_state: string
          driver_age: number | null
          flight_number: string
          form_data: NonNullable<Json>
          id: string
          interim_id: string | null
          licence_expiry: string | null
          licence_issued_in: string
          licence_number: string
          notes: string
          pickup_at: string
          pickup_location_id: string
          pricing_status: string
          request_id: string | null
          reservation_no: string
          return_at: string
          return_location_id: string
          revision: number
          source: string
          status: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          additional_drivers?: NonNullable<Json>
          agent_name?: string
          agent_reference?: string
          cancel_reason?: string
          category_id: string
          created_at?: string
          created_by?: string | null
          customer_address?: string
          customer_city?: string
          customer_country?: string
          customer_dob?: string | null
          customer_email?: string
          customer_first_name?: string
          customer_id?: string | null
          customer_last_name?: string
          customer_mobile?: string
          customer_phone?: string
          customer_postcode?: string
          customer_state?: string
          driver_age?: number | null
          flight_number?: string
          form_data?: NonNullable<Json>
          id?: string
          interim_id?: string | null
          licence_expiry?: string | null
          licence_issued_in?: string
          licence_number?: string
          notes?: string
          pickup_at: string
          pickup_location_id: string
          pricing_status?: string
          request_id?: string | null
          reservation_no: string
          return_at: string
          return_location_id: string
          revision?: number
          source?: string
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          additional_drivers?: NonNullable<Json>
          agent_name?: string
          agent_reference?: string
          cancel_reason?: string
          category_id?: string
          created_at?: string
          created_by?: string | null
          customer_address?: string
          customer_city?: string
          customer_country?: string
          customer_dob?: string | null
          customer_email?: string
          customer_first_name?: string
          customer_id?: string | null
          customer_last_name?: string
          customer_mobile?: string
          customer_phone?: string
          customer_postcode?: string
          customer_state?: string
          driver_age?: number | null
          flight_number?: string
          form_data?: NonNullable<Json>
          id?: string
          interim_id?: string | null
          licence_expiry?: string | null
          licence_issued_in?: string
          licence_number?: string
          notes?: string
          pickup_at?: string
          pickup_location_id?: string
          pricing_status?: string
          request_id?: string | null
          reservation_no?: string
          return_at?: string
          return_location_id?: string
          revision?: number
          source?: string
          status?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_reservations_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "vehicle_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_reservations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_reservations_interim_id_fkey"
            columns: ["interim_id"]
            isOneToOne: false
            referencedRelation: "interim_reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_reservations_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_reservations_return_location_id_fkey"
            columns: ["return_location_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_staff_access: {
        Row: {
          access_level: string
          active: boolean
          created_at: string
          deleted: boolean
          email: string
          first_name: string
          last_name: string
          location_id: string | null
          menus: NonNullable<Json>
          notes: string
          permissions: NonNullable<Json>
          phone: string
          revision: number
          staff_role: string
          title: string
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          active?: boolean
          created_at?: string
          deleted?: boolean
          email: string
          first_name?: string
          last_name?: string
          location_id?: string | null
          menus?: NonNullable<Json>
          notes?: string
          permissions?: NonNullable<Json>
          phone?: string
          revision?: number
          staff_role?: string
          title?: string
          updated_at?: string
          user_id: string
          username?: string
        }
        Update: {
          access_level?: string
          active?: boolean
          created_at?: string
          deleted?: boolean
          email?: string
          first_name?: string
          last_name?: string
          location_id?: string | null
          menus?: NonNullable<Json>
          notes?: string
          permissions?: NonNullable<Json>
          phone?: string
          revision?: number
          staff_role?: string
          title?: string
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_staff_access_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_staff_history: {
        Row: {
          action: string
          changed_by: string
          created_at: string
          detail: NonNullable<Json>
          id: string
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_by: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          staff_id: string
        }
        Update: {
          action?: string
          changed_by?: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          staff_id?: string
        }
        Relationships: []
      }
      booking_staff_login_limits: {
        Row: {
          attempts: number
          key: string
          updated_at: string
          window_started: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          key: string
          updated_at?: string
          window_started?: string
        }
        Update: {
          attempts?: number
          key?: string
          updated_at?: string
          window_started?: string
        }
        Relationships: []
      }
      booking_system_parameters: {
        Row: {
          created_at: string
          id: string
          params: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          params?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          params?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      booking_system_setup: {
        Row: {
          active: boolean
          code: string
          created_at: string
          created_by: string | null
          data: NonNullable<Json>
          id: string
          kind: string
          name: string
          notes: string
          rcm_id: number | null
          revision: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code?: string
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          id: string
          kind: string
          name: string
          notes?: string
          rcm_id?: number | null
          revision?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          id?: string
          kind?: string
          name?: string
          notes?: string
          rcm_id?: number | null
          revision?: number
          updated_at?: string
        }
        Relationships: []
      }
      booking_system_setup_history: {
        Row: {
          after_record: NonNullable<Json>
          before_record: Json | null
          changed_by: string | null
          created_at: string
          id: string
          setup_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          after_record: NonNullable<Json>
          before_record?: Json | null
          changed_by?: string | null
          created_at?: string
          id?: string
          setup_id: string
          updated_at?: string
        }
        Update: {
          after_record?: NonNullable<Json>
          before_record?: Json | null
          changed_by?: string | null
          created_at?: string
          id?: string
          setup_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_system_setup_history_setup_id_fkey"
            columns: ["setup_id"]
            isOneToOne: false
            referencedRelation: "booking_system_setup"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_vehicle_costs: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          created_by_name: string
          file_name: string
          file_path: string
          id: string
          invoice_date: string
          invoice_number: string
          rego: string
          source_key: string
          summary: string
          supplier: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string
          created_by_name?: string
          file_name?: string
          file_path?: string
          id?: string
          invoice_date: string
          invoice_number?: string
          rego: string
          source_key?: string
          summary: string
          supplier: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          created_by_name?: string
          file_name?: string
          file_path?: string
          id?: string
          invoice_date?: string
          invoice_number?: string
          rego?: string
          source_key?: string
          summary?: string
          supplier?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_vehicle_costs_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_vehicle_invoice_imports: {
        Row: {
          call_limit: number
          calls: number
          created_at: string
          created_by: string
          id: string
          lease: string | null
          lease_until: string | null
          listed: boolean
          message_offset: number
          pause_reason: string
          scope: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          call_limit?: number
          calls?: number
          created_at?: string
          created_by?: string
          id?: string
          lease?: string | null
          lease_until?: string | null
          listed?: boolean
          message_offset?: number
          pause_reason?: string
          scope?: string
          status?: string
          updated_at?: string
        }
        Update: {
          call_limit?: number
          calls?: number
          created_at?: string
          created_by?: string
          id?: string
          lease?: string | null
          lease_until?: string | null
          listed?: boolean
          message_offset?: number
          pause_reason?: string
          scope?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_vehicle_invoice_items: {
        Row: {
          attachment_id: string
          attempts: number
          content_hash: string
          cost_id: string | null
          created_at: string
          file_name: string
          id: string
          import_id: string
          message_id: string
          reading: Json | null
          reason: string
          received_at: string
          source_key: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_id: string
          attempts?: number
          content_hash?: string
          cost_id?: string | null
          created_at?: string
          file_name: string
          id?: string
          import_id: string
          message_id: string
          reading?: Json | null
          reason?: string
          received_at: string
          source_key: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Update: {
          attachment_id?: string
          attempts?: number
          content_hash?: string
          cost_id?: string | null
          created_at?: string
          file_name?: string
          id?: string
          import_id?: string
          message_id?: string
          reading?: Json | null
          reason?: string
          received_at?: string
          source_key?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_vehicle_invoice_items_cost_id_fkey"
            columns: ["cost_id"]
            isOneToOne: false
            referencedRelation: "booking_vehicle_costs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_vehicle_invoice_items_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "booking_vehicle_invoice_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          additional_driver_signature: string | null
          agency: string | null
          agency_branch: string | null
          agent_collected: number | null
          agent_commission: number | null
          agent_email: string | null
          agent_name: string | null
          booked_by: string | null
          booking_data: Json | null
          booking_reference: string | null
          booking_status: string | null
          booking_total: number | null
          booking_type: string | null
          brand: string | null
          car_id: string | null
          company_name: string | null
          converted_from: string | null
          created_at: string
          created_by: string | null
          customer_address: string | null
          customer_age: number | null
          customer_country: string | null
          customer_dob: string | null
          customer_email: string | null
          customer_fax: string | null
          customer_first_name: string | null
          customer_last_name: string | null
          customer_license_number: string | null
          customer_mobile: string | null
          customer_phone: string | null
          customer_postcode: string | null
          customer_state: string | null
          customer_suburb: string | null
          daily_rate: number | null
          date_booked: string | null
          date_closed: string | null
          dropoff_date: string
          dropoff_location_id: string | null
          dropoff_location_name: string | null
          dropoff_time: string
          extra_fee_1: string | null
          extra_fee_1_value: number | null
          extra_fee_10: string | null
          extra_fee_10_value: number | null
          extra_fee_2: string | null
          extra_fee_2_value: number | null
          extra_fee_3: string | null
          extra_fee_3_value: number | null
          extra_fee_4: string | null
          extra_fee_4_value: number | null
          extra_fee_5: string | null
          extra_fee_5_value: number | null
          extra_fee_6: string | null
          extra_fee_6_value: number | null
          extra_fee_7: string | null
          extra_fee_7_value: number | null
          extra_fee_8: string | null
          extra_fee_8_value: number | null
          extra_fee_9: string | null
          extra_fee_9_value: number | null
          extras_total: number | null
          fuel_in: string | null
          fuel_out: string | null
          hired_by: string | null
          hirer_signature: string | null
          id: string
          import_data: Json | null
          import_file_name: string | null
          import_row_count: number | null
          insurance_fee: number | null
          insurance_options: Json | null
          insurance_total: number | null
          kms_in: string | null
          kms_out: string | null
          license_exp_date: string | null
          license_issued: string | null
          local_address: string | null
          mailing_list: string | null
          no_travelling: number | null
          notes: string | null
          occupation: string | null
          payment_intent_id: string | null
          payment_method: string | null
          payment_status: string | null
          pickup_date: string
          pickup_location_id: string | null
          pickup_location_name: string | null
          pickup_time: string
          processed_at: string | null
          rcm_customer_id: string | null
          rcm_ref_no: string | null
          reference_no: string | null
          referral_name: string | null
          referrals: string | null
          reservation_reference: string | null
          sales_tax: number | null
          selected_extras: Json | null
          signed_at: string | null
          signed_by_name: string | null
          source: string | null
          special_requirements: string | null
          state_tax: number | null
          total_amount: number | null
          total_days: number
          total_extra_inc_insurance: number | null
          transmission: string | null
          updated_at: string
          uploaded_at: string | null
          user_id: string | null
          vehicle_category: string | null
          vehicle_id: string | null
          vehicle_name: string | null
          vehicle_rego: string | null
          vehicle_total: number | null
          vehicle_type: string | null
          youngest_driver: number | null
        }
        ComputedFields: never
        Insert: {
          additional_driver_signature?: string | null
          agency?: string | null
          agency_branch?: string | null
          agent_collected?: number | null
          agent_commission?: number | null
          agent_email?: string | null
          agent_name?: string | null
          booked_by?: string | null
          booking_data?: Json | null
          booking_reference?: string | null
          booking_status?: string | null
          booking_total?: number | null
          booking_type?: string | null
          brand?: string | null
          car_id?: string | null
          company_name?: string | null
          converted_from?: string | null
          created_at?: string
          created_by?: string | null
          customer_address?: string | null
          customer_age?: number | null
          customer_country?: string | null
          customer_dob?: string | null
          customer_email?: string | null
          customer_fax?: string | null
          customer_first_name?: string | null
          customer_last_name?: string | null
          customer_license_number?: string | null
          customer_mobile?: string | null
          customer_phone?: string | null
          customer_postcode?: string | null
          customer_state?: string | null
          customer_suburb?: string | null
          daily_rate?: number | null
          date_booked?: string | null
          date_closed?: string | null
          dropoff_date: string
          dropoff_location_id?: string | null
          dropoff_location_name?: string | null
          dropoff_time: string
          extra_fee_1?: string | null
          extra_fee_1_value?: number | null
          extra_fee_10?: string | null
          extra_fee_10_value?: number | null
          extra_fee_2?: string | null
          extra_fee_2_value?: number | null
          extra_fee_3?: string | null
          extra_fee_3_value?: number | null
          extra_fee_4?: string | null
          extra_fee_4_value?: number | null
          extra_fee_5?: string | null
          extra_fee_5_value?: number | null
          extra_fee_6?: string | null
          extra_fee_6_value?: number | null
          extra_fee_7?: string | null
          extra_fee_7_value?: number | null
          extra_fee_8?: string | null
          extra_fee_8_value?: number | null
          extra_fee_9?: string | null
          extra_fee_9_value?: number | null
          extras_total?: number | null
          fuel_in?: string | null
          fuel_out?: string | null
          hired_by?: string | null
          hirer_signature?: string | null
          id?: string
          import_data?: Json | null
          import_file_name?: string | null
          import_row_count?: number | null
          insurance_fee?: number | null
          insurance_options?: Json | null
          insurance_total?: number | null
          kms_in?: string | null
          kms_out?: string | null
          license_exp_date?: string | null
          license_issued?: string | null
          local_address?: string | null
          mailing_list?: string | null
          no_travelling?: number | null
          notes?: string | null
          occupation?: string | null
          payment_intent_id?: string | null
          payment_method?: string | null
          payment_status?: string | null
          pickup_date: string
          pickup_location_id?: string | null
          pickup_location_name?: string | null
          pickup_time: string
          processed_at?: string | null
          rcm_customer_id?: string | null
          rcm_ref_no?: string | null
          reference_no?: string | null
          referral_name?: string | null
          referrals?: string | null
          reservation_reference?: string | null
          sales_tax?: number | null
          selected_extras?: Json | null
          signed_at?: string | null
          signed_by_name?: string | null
          source?: string | null
          special_requirements?: string | null
          state_tax?: number | null
          total_amount?: number | null
          total_days: number
          total_extra_inc_insurance?: number | null
          transmission?: string | null
          updated_at?: string
          uploaded_at?: string | null
          user_id?: string | null
          vehicle_category?: string | null
          vehicle_id?: string | null
          vehicle_name?: string | null
          vehicle_rego?: string | null
          vehicle_total?: number | null
          vehicle_type?: string | null
          youngest_driver?: number | null
        }
        Update: {
          additional_driver_signature?: string | null
          agency?: string | null
          agency_branch?: string | null
          agent_collected?: number | null
          agent_commission?: number | null
          agent_email?: string | null
          agent_name?: string | null
          booked_by?: string | null
          booking_data?: Json | null
          booking_reference?: string | null
          booking_status?: string | null
          booking_total?: number | null
          booking_type?: string | null
          brand?: string | null
          car_id?: string | null
          company_name?: string | null
          converted_from?: string | null
          created_at?: string
          created_by?: string | null
          customer_address?: string | null
          customer_age?: number | null
          customer_country?: string | null
          customer_dob?: string | null
          customer_email?: string | null
          customer_fax?: string | null
          customer_first_name?: string | null
          customer_last_name?: string | null
          customer_license_number?: string | null
          customer_mobile?: string | null
          customer_phone?: string | null
          customer_postcode?: string | null
          customer_state?: string | null
          customer_suburb?: string | null
          daily_rate?: number | null
          date_booked?: string | null
          date_closed?: string | null
          dropoff_date?: string
          dropoff_location_id?: string | null
          dropoff_location_name?: string | null
          dropoff_time?: string
          extra_fee_1?: string | null
          extra_fee_1_value?: number | null
          extra_fee_10?: string | null
          extra_fee_10_value?: number | null
          extra_fee_2?: string | null
          extra_fee_2_value?: number | null
          extra_fee_3?: string | null
          extra_fee_3_value?: number | null
          extra_fee_4?: string | null
          extra_fee_4_value?: number | null
          extra_fee_5?: string | null
          extra_fee_5_value?: number | null
          extra_fee_6?: string | null
          extra_fee_6_value?: number | null
          extra_fee_7?: string | null
          extra_fee_7_value?: number | null
          extra_fee_8?: string | null
          extra_fee_8_value?: number | null
          extra_fee_9?: string | null
          extra_fee_9_value?: number | null
          extras_total?: number | null
          fuel_in?: string | null
          fuel_out?: string | null
          hired_by?: string | null
          hirer_signature?: string | null
          id?: string
          import_data?: Json | null
          import_file_name?: string | null
          import_row_count?: number | null
          insurance_fee?: number | null
          insurance_options?: Json | null
          insurance_total?: number | null
          kms_in?: string | null
          kms_out?: string | null
          license_exp_date?: string | null
          license_issued?: string | null
          local_address?: string | null
          mailing_list?: string | null
          no_travelling?: number | null
          notes?: string | null
          occupation?: string | null
          payment_intent_id?: string | null
          payment_method?: string | null
          payment_status?: string | null
          pickup_date?: string
          pickup_location_id?: string | null
          pickup_location_name?: string | null
          pickup_time?: string
          processed_at?: string | null
          rcm_customer_id?: string | null
          rcm_ref_no?: string | null
          reference_no?: string | null
          referral_name?: string | null
          referrals?: string | null
          reservation_reference?: string | null
          sales_tax?: number | null
          selected_extras?: Json | null
          signed_at?: string | null
          signed_by_name?: string | null
          source?: string | null
          special_requirements?: string | null
          state_tax?: number | null
          total_amount?: number | null
          total_days?: number
          total_extra_inc_insurance?: number | null
          transmission?: string | null
          updated_at?: string
          uploaded_at?: string | null
          user_id?: string | null
          vehicle_category?: string | null
          vehicle_id?: string | null
          vehicle_name?: string | null
          vehicle_rego?: string | null
          vehicle_total?: number | null
          vehicle_type?: string | null
          youngest_driver?: number | null
        }
        Relationships: []
      }
      branches: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      broker_rcm_bookings: {
        Row: {
          agent_collected_amount: number
          agent_reference: string
          broker_id: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          quote: NonNullable<Json>
          rcm_reservationno: string | null
          rcm_reservationref: string | null
          request_hash: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_collected_amount?: number
          agent_reference: string
          broker_id: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          quote?: NonNullable<Json>
          rcm_reservationno?: string | null
          rcm_reservationref?: string | null
          request_hash: string
          status?: string
          updated_at?: string
        }
        Update: {
          agent_collected_amount?: number
          agent_reference?: string
          broker_id?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          quote?: NonNullable<Json>
          rcm_reservationno?: string | null
          rcm_reservationref?: string | null
          request_hash?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "broker_rcm_bookings_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "agent_brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      competitor_rate_quotes: {
        Row: {
          collected_on: string
          created_at: string
          daily_rate: number
          days: number
          id: string
          market_code: string
          pickup_date: string
          search_id: string
          source: string
          supplier: string
          total: number
          vehicle: string
          vehicle_class: string
        }
        ComputedFields: never
        Insert: {
          collected_on: string
          created_at?: string
          daily_rate: number
          days: number
          id?: string
          market_code: string
          pickup_date: string
          search_id: string
          source?: string
          supplier?: string
          total: number
          vehicle?: string
          vehicle_class: string
        }
        Update: {
          collected_on?: string
          created_at?: string
          daily_rate?: number
          days?: number
          id?: string
          market_code?: string
          pickup_date?: string
          search_id?: string
          source?: string
          supplier?: string
          total?: number
          vehicle?: string
          vehicle_class?: string
        }
        Relationships: [
          {
            foreignKeyName: "competitor_rate_quotes_search_id_fkey"
            columns: ["search_id"]
            isOneToOne: false
            referencedRelation: "competitor_rate_searches"
            referencedColumns: ["id"]
          },
        ]
      }
      competitor_rate_searches: {
        Row: {
          car_group: string
          collected_on: string
          created_at: string
          days: number
          error: string | null
          finished_at: string | null
          id: string
          market_code: string
          pickup_date: string
          quotes_found: number
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          car_group?: string
          collected_on: string
          created_at?: string
          days: number
          error?: string | null
          finished_at?: string | null
          id?: string
          market_code: string
          pickup_date: string
          quotes_found?: number
          source?: string
          status?: string
        }
        Update: {
          car_group?: string
          collected_on?: string
          created_at?: string
          days?: number
          error?: string | null
          finished_at?: string | null
          id?: string
          market_code?: string
          pickup_date?: string
          quotes_found?: number
          source?: string
          status?: string
        }
        Relationships: []
      }
      competitor_rate_watches: {
        Row: {
          active: boolean
          car_group: string
          category_id: string
          ceiling_rate: number | null
          class_match: string[]
          created_at: string
          floor_rate: number
          id: string
          location_id: string
          market_code: string
          offset_percent: number
          strategy: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          car_group?: string
          category_id: string
          ceiling_rate?: number | null
          class_match: string[]
          created_at?: string
          floor_rate?: number
          id?: string
          location_id: string
          market_code: string
          offset_percent?: number
          strategy?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          car_group?: string
          category_id?: string
          ceiling_rate?: number | null
          class_match?: string[]
          created_at?: string
          floor_rate?: number
          id?: string
          location_id?: string
          market_code?: string
          offset_percent?: number
          strategy?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "competitor_rate_watches_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "vehicle_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competitor_rate_watches_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_documents: {
        Row: {
          created_at: string
          doc_type: Database["public"]["Enums"]["document_type"]
          file_name: string | null
          file_path: string
          id: string
          licence_expiry: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["document_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_type: Database["public"]["Enums"]["document_type"]
          file_name?: string | null
          file_path: string
          id?: string
          licence_expiry?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          doc_type?: Database["public"]["Enums"]["document_type"]
          file_name?: string | null
          file_path?: string
          id?: string
          licence_expiry?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          address: string | null
          city: string | null
          country: string | null
          created_at: string
          customer_id: string | null
          dob: string | null
          email: string
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          first_name: string
          id: string
          last_name: string
          license_country: string | null
          license_expiry: string | null
          license_number: string | null
          mobile: string | null
          occupation: string | null
          passport_number: string | null
          phone: string | null
          postcode: string | null
          state_province: string | null
          suburb: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          customer_id?: string | null
          dob?: string | null
          email: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name: string
          id?: string
          last_name: string
          license_country?: string | null
          license_expiry?: string | null
          license_number?: string | null
          mobile?: string | null
          occupation?: string | null
          passport_number?: string | null
          phone?: string | null
          postcode?: string | null
          state_province?: string | null
          suburb?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          customer_id?: string | null
          dob?: string | null
          email?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string
          id?: string
          last_name?: string
          license_country?: string | null
          license_expiry?: string | null
          license_number?: string | null
          mobile?: string | null
          occupation?: string | null
          passport_number?: string | null
          phone?: string | null
          postcode?: string | null
          state_province?: string | null
          suburb?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      fleet_extra_items: {
        Row: {
          branch: string
          created_at: string
          id: string
          name: string
          notes: string
          serial_number: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch?: string
          created_at?: string
          id?: string
          name: string
          notes?: string
          serial_number?: string
          status?: string
          updated_at?: string
        }
        Update: {
          branch?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string
          serial_number?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      fleet_vehicle_details: {
        Row: {
          colour: string
          created_at: string
          engine_number: string
          fleet_number: string
          fuel_type: string
          inspection_due: string | null
          key_number: string
          notes: string
          odometer: number | null
          off_fleet_date: string | null
          on_fleet_date: string | null
          owning_branch: string
          registration_due: string | null
          ruc_due_km: number | null
          service_due_km: number | null
          tank_capacity: number | null
          transmission: string
          updated_at: string
          vehicle_id: string
          vin: string
        }
        ComputedFields: never
        Insert: {
          colour?: string
          created_at?: string
          engine_number?: string
          fleet_number?: string
          fuel_type?: string
          inspection_due?: string | null
          key_number?: string
          notes?: string
          odometer?: number | null
          off_fleet_date?: string | null
          on_fleet_date?: string | null
          owning_branch?: string
          registration_due?: string | null
          ruc_due_km?: number | null
          service_due_km?: number | null
          tank_capacity?: number | null
          transmission?: string
          updated_at?: string
          vehicle_id: string
          vin?: string
        }
        Update: {
          colour?: string
          created_at?: string
          engine_number?: string
          fleet_number?: string
          fuel_type?: string
          inspection_due?: string | null
          key_number?: string
          notes?: string
          odometer?: number | null
          off_fleet_date?: string | null
          on_fleet_date?: string | null
          owning_branch?: string
          registration_due?: string | null
          ruc_due_km?: number | null
          service_due_km?: number | null
          tank_capacity?: number | null
          transmission?: string
          updated_at?: string
          vehicle_id?: string
          vin?: string
        }
        Relationships: [
          {
            foreignKeyName: "fleet_vehicle_details_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      interim_occupancies: {
        Row: {
          active: boolean
          booking_reference: string | null
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string
          dropoff_branch: string
          ends_at: string
          id: string
          kind: string
          pickup_branch: string
          source_key: string | null
          staff_note: string
          starts_at: string
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          booking_reference?: string | null
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string
          dropoff_branch: string
          ends_at: string
          id?: string
          kind: string
          pickup_branch: string
          source_key?: string | null
          staff_note?: string
          starts_at: string
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          active?: boolean
          booking_reference?: string | null
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string
          dropoff_branch?: string
          ends_at?: string
          id?: string
          kind?: string
          pickup_branch?: string
          source_key?: string | null
          staff_note?: string
          starts_at?: string
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "interim_occupancies_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "interim_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      interim_payment_attempts: {
        Row: {
          amount: number
          client_secret: string | null
          created_at: string
          currency: string
          error: string | null
          id: string
          intent_id: string | null
          merchant_order_id: string
          notification_attempted_at: string | null
          notification_first_at: string | null
          notification_id: string | null
          notification_status: string
          payment_method: string
          payment_type: string
          provider_status: string | null
          rcm_payment_error: string | null
          rcm_payment_status: string
          reservation_id: string
          status: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_secret?: string | null
          created_at?: string
          currency?: string
          error?: string | null
          id?: string
          intent_id?: string | null
          merchant_order_id: string
          notification_attempted_at?: string | null
          notification_first_at?: string | null
          notification_id?: string | null
          notification_status?: string
          payment_method: string
          payment_type: string
          provider_status?: string | null
          rcm_payment_error?: string | null
          rcm_payment_status?: string
          reservation_id: string
          status?: string
          total: number
          updated_at?: string
        }
        Update: {
          amount?: number
          client_secret?: string | null
          created_at?: string
          currency?: string
          error?: string | null
          id?: string
          intent_id?: string | null
          merchant_order_id?: string
          notification_attempted_at?: string | null
          notification_first_at?: string | null
          notification_id?: string | null
          notification_status?: string
          payment_method?: string
          payment_type?: string
          provider_status?: string | null
          rcm_payment_error?: string | null
          rcm_payment_status?: string
          reservation_id?: string
          status?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interim_payment_attempts_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "interim_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      interim_payment_events: {
        Row: {
          created_at: string
          handled_at: string
          id: string
          intent_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handled_at?: string
          id: string
          intent_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          handled_at?: string
          id?: string
          intent_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      interim_rcm_refunds: {
        Row: {
          amount: number
          created_at: string
          currency: string
          error: string | null
          id: string
          payment_id: string
          provider: string
          provider_reference: string | null
          reason: string
          reservation_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          error?: string | null
          id?: string
          payment_id: string
          provider: string
          provider_reference?: string | null
          reason: string
          reservation_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          error?: string | null
          id?: string
          payment_id?: string
          provider?: string
          provider_reference?: string | null
          reason?: string
          reservation_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interim_rcm_refunds_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "interim_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      interim_reservations: {
        Row: {
          amount_paid: number
          booking_number: string
          branch: string
          created_at: string
          customer_email: string
          customer_email_attempted_at: string | null
          customer_email_error: string | null
          customer_email_first_attempt_at: string | null
          customer_email_id: string | null
          customer_email_sent_at: string | null
          customer_email_status: string
          customer_name: string
          customer_phone: string
          driver_age: number
          ends_at: string
          id: string
          occupancy_id: string
          payment_status: string
          quote: NonNullable<Json>
          reference: string
          request_id: string
          staff_email_attempted_at: string | null
          staff_email_error: string | null
          staff_email_first_attempt_at: string | null
          staff_email_id: string | null
          staff_email_sent_at: string | null
          staff_email_status: string
          staff_note: string
          starts_at: string
          status: string
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          booking_number?: string
          branch: string
          created_at?: string
          customer_email: string
          customer_email_attempted_at?: string | null
          customer_email_error?: string | null
          customer_email_first_attempt_at?: string | null
          customer_email_id?: string | null
          customer_email_sent_at?: string | null
          customer_email_status?: string
          customer_name: string
          customer_phone: string
          driver_age: number
          ends_at: string
          id?: string
          occupancy_id: string
          payment_status?: string
          quote: NonNullable<Json>
          reference?: string
          request_id: string
          staff_email_attempted_at?: string | null
          staff_email_error?: string | null
          staff_email_first_attempt_at?: string | null
          staff_email_id?: string | null
          staff_email_sent_at?: string | null
          staff_email_status?: string
          staff_note?: string
          starts_at: string
          status?: string
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          amount_paid?: number
          booking_number?: string
          branch?: string
          created_at?: string
          customer_email?: string
          customer_email_attempted_at?: string | null
          customer_email_error?: string | null
          customer_email_first_attempt_at?: string | null
          customer_email_id?: string | null
          customer_email_sent_at?: string | null
          customer_email_status?: string
          customer_name?: string
          customer_phone?: string
          driver_age?: number
          ends_at?: string
          id?: string
          occupancy_id?: string
          payment_status?: string
          quote?: NonNullable<Json>
          reference?: string
          request_id?: string
          staff_email_attempted_at?: string | null
          staff_email_error?: string | null
          staff_email_first_attempt_at?: string | null
          staff_email_id?: string | null
          staff_email_sent_at?: string | null
          staff_email_status?: string
          staff_note?: string
          starts_at?: string
          status?: string
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "interim_reservations_occupancy_id_fkey"
            columns: ["occupancy_id"]
            isOneToOne: true
            referencedRelation: "interim_occupancies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interim_reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "interim_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      interim_settings: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          rates_include_gst: boolean | null
          source_reviewed_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id: string
          rates_include_gst?: boolean | null
          source_reviewed_at: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          rates_include_gst?: boolean | null
          source_reviewed_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      interim_submission_limits: {
        Row: {
          attempts: number
          created_at: string
          key_hash: string
          updated_at: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          key_hash: string
          updated_at?: string
          window_start?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          key_hash?: string
          updated_at?: string
          window_start?: string
        }
        Relationships: []
      }
      interim_vehicles: {
        Row: {
          branch: string
          category: string
          created_at: string
          id: string
          model: string
          reason: string | null
          registration: string
          status: string
          updated_at: string
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          branch: string
          category: string
          created_at?: string
          id: string
          model: string
          reason?: string | null
          registration: string
          status?: string
          updated_at?: string
          vehicle_type: string
        }
        Update: {
          branch?: string
          category?: string
          created_at?: string
          id?: string
          model?: string
          reason?: string | null
          registration?: string
          status?: string
          updated_at?: string
          vehicle_type?: string
        }
        Relationships: []
      }
      low_cost_rental_blogs: {
        Row: {
          author: string
          category: string
          content: string
          created_at: string
          excerpt: string
          id: string
          image_url: string | null
          meta_description: string | null
          meta_title: string | null
          published: boolean
          read_time: string
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author?: string
          category?: string
          content: string
          created_at?: string
          excerpt: string
          id?: string
          image_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          published?: boolean
          read_time?: string
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          author?: string
          category?: string
          content?: string
          created_at?: string
          excerpt?: string
          id?: string
          image_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          published?: boolean
          read_time?: string
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      payment_transactions: {
        Row: {
          amount: number
          booking_reference: string | null
          created_at: string
          currency: string
          customer_email: string | null
          id: string
          provider: string
          provider_intent_id: string | null
          provider_payment_method: string | null
          raw_payload: Json | null
          reservation_reference: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          booking_reference?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          id?: string
          provider?: string
          provider_intent_id?: string | null
          provider_payment_method?: string | null
          raw_payload?: Json | null
          reservation_reference?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          booking_reference?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          id?: string
          provider?: string
          provider_intent_id?: string | null
          provider_payment_method?: string | null
          raw_payload?: Json | null
          reservation_reference?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      photo_batches: {
        Row: {
          batch_id: string
          batch_label: string
          created_at: string
          id: string
          photo_count: number
          rego: string
          rego_search: string | null
          reservation_no: string
          reservation_search: string | null
          sort_key: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          batch_label: string
          created_at?: string
          id?: string
          photo_count?: number
          rego?: string
          rego_search?: never
          reservation_no: string
          reservation_search?: never
          sort_key: number
          updated_at?: string
        }
        Update: {
          batch_id?: string
          batch_label?: string
          created_at?: string
          id?: string
          photo_count?: number
          rego?: string
          rego_search?: never
          reservation_no?: string
          reservation_search?: never
          sort_key?: number
          updated_at?: string
        }
        Relationships: []
      }
      pickup_activation_reminder_log: {
        Row: {
          booking_reference: string
          channel: string
          customer_email: string
          id: string
          provider_id: string | null
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          booking_reference: string
          channel: string
          customer_email: string
          id?: string
          provider_id?: string | null
          sent_at?: string
        }
        Update: {
          booking_reference?: string
          channel?: string
          customer_email?: string
          id?: string
          provider_id?: string | null
          sent_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          email: string | null
          full_name: string | null
          id: string
          provider: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          provider?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          provider?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      quote_reminder_log: {
        Row: {
          booking_reference: string
          click_count: number
          clicked_at: string | null
          customer_email: string
          email_id: string | null
          id: string
          kind: string
          open_count: number
          opened_at: string | null
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          booking_reference: string
          click_count?: number
          clicked_at?: string | null
          customer_email: string
          email_id?: string | null
          id?: string
          kind: string
          open_count?: number
          opened_at?: string | null
          sent_at?: string
        }
        Update: {
          booking_reference?: string
          click_count?: number
          clicked_at?: string | null
          customer_email?: string
          email_id?: string | null
          id?: string
          kind?: string
          open_count?: number
          opened_at?: string | null
          sent_at?: string
        }
        Relationships: []
      }
      rcm_quote_access: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          id: string
          reservation_ref: string
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          expires_at: string
          id?: string
          reservation_ref: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          reservation_ref?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      rcm_quote_request_limits: {
        Row: {
          attempts: number
          created_at: string
          key_hash: string
          updated_at: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          key_hash: string
          updated_at?: string
          window_start?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          key_hash?: string
          updated_at?: string
          window_start?: string
        }
        Relationships: []
      }
      saved_payment_methods: {
        Row: {
          card_brand: string | null
          card_expiry: string | null
          card_last4: string | null
          created_at: string
          id: string
          provider: string
          provider_consent_id: string | null
          provider_customer_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_brand?: string | null
          card_expiry?: string | null
          card_last4?: string | null
          created_at?: string
          id?: string
          provider?: string
          provider_consent_id?: string | null
          provider_customer_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          card_brand?: string | null
          card_expiry?: string | null
          card_last4?: string | null
          created_at?: string
          id?: string
          provider?: string
          provider_consent_id?: string | null
          provider_customer_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      search_events: {
        Row: {
          category_id: string | null
          category_name: string | null
          created_at: string
          driver_age_id: string | null
          dropoff_date: string | null
          dropoff_location_id: string | null
          dropoff_location_name: string | null
          dropoff_time: string | null
          has_promo_code: boolean | null
          id: string
          page_path: string | null
          pickup_date: string | null
          pickup_location_id: string | null
          pickup_location_name: string | null
          pickup_time: string | null
          promo_code: string | null
          referrer: string | null
          same_location: boolean | null
          session_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          category_name?: string | null
          created_at?: string
          driver_age_id?: string | null
          dropoff_date?: string | null
          dropoff_location_id?: string | null
          dropoff_location_name?: string | null
          dropoff_time?: string | null
          has_promo_code?: boolean | null
          id?: string
          page_path?: string | null
          pickup_date?: string | null
          pickup_location_id?: string | null
          pickup_location_name?: string | null
          pickup_time?: string | null
          promo_code?: string | null
          referrer?: string | null
          same_location?: boolean | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          category_id?: string | null
          category_name?: string | null
          created_at?: string
          driver_age_id?: string | null
          dropoff_date?: string | null
          dropoff_location_id?: string | null
          dropoff_location_name?: string | null
          dropoff_time?: string | null
          has_promo_code?: boolean | null
          id?: string
          page_path?: string | null
          pickup_date?: string | null
          pickup_location_id?: string | null
          pickup_location_name?: string | null
          pickup_time?: string | null
          promo_code?: string | null
          referrer?: string | null
          same_location?: boolean | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicle_categories: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      vehicle_groom_checklists: {
        Row: {
          checked_at: string
          checked_by_name: string
          checked_by_user_id: string | null
          created_at: string
          id: string
          issues_found: boolean
          items: NonNullable<Json>
          notes: string | null
          odometer: number | null
          updated_at: string
          vehicle_id: string
          vehicle_rego: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          checked_by_name: string
          checked_by_user_id?: string | null
          created_at?: string
          id?: string
          issues_found?: boolean
          items?: NonNullable<Json>
          notes?: string | null
          odometer?: number | null
          updated_at?: string
          vehicle_id: string
          vehicle_rego: string
        }
        Update: {
          checked_at?: string
          checked_by_name?: string
          checked_by_user_id?: string | null
          created_at?: string
          id?: string
          issues_found?: boolean
          items?: NonNullable<Json>
          notes?: string | null
          odometer?: number | null
          updated_at?: string
          vehicle_id?: string
          vehicle_rego?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_groom_checklists_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_rental_rates: {
        Row: {
          created_at: string
          daily_rate: number | null
          id: string
          rental_period_days: number
          scraped_at: string
          updated_at: string
          vehicle_category: string
          website_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily_rate?: number | null
          id?: string
          rental_period_days: number
          scraped_at?: string
          updated_at?: string
          vehicle_category: string
          website_name: string
        }
        Update: {
          created_at?: string
          daily_rate?: number | null
          id?: string
          rental_period_days?: number
          scraped_at?: string
          updated_at?: string
          vehicle_category?: string
          website_name?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          active: boolean
          branch: string | null
          category: string | null
          created_at: string
          id: string
          make: string | null
          model: string | null
          notes: string | null
          rego: string
          updated_at: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          branch?: string | null
          category?: string | null
          created_at?: string
          id?: string
          make?: string | null
          model?: string | null
          notes?: string | null
          rego: string
          updated_at?: string
          year?: number | null
        }
        Update: {
          active?: boolean
          branch?: string | null
          category?: string | null
          created_at?: string
          id?: string
          make?: string | null
          model?: string | null
          notes?: string | null
          rego?: string
          updated_at?: string
          year?: number | null
        }
        Relationships: []
      }
      voice_booking_requests: {
        Row: {
          confirmation_email_id: string | null
          created_at: string
          expected_amount: number | null
          id: string
          quote_email_id: string | null
          request_data: NonNullable<Json>
          request_id: string
          reservation_number: string | null
          reservation_reference: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmation_email_id?: string | null
          created_at?: string
          expected_amount?: number | null
          id?: string
          quote_email_id?: string | null
          request_data: NonNullable<Json>
          request_id: string
          reservation_number?: string | null
          reservation_reference?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          confirmation_email_id?: string | null
          created_at?: string
          expected_amount?: number | null
          id?: string
          quote_email_id?: string | null
          request_data?: NonNullable<Json>
          request_id?: string
          reservation_number?: string | null
          reservation_reference?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      booking_agreement_save: {
        Args: {
          _additional: string
          _hirer: string
          _id: string
          _revision: number
          _snapshot: Json
          _staff: string
        }
        Returns: string
      }
      booking_apply_windcave_operation: {
        Args: {
          _amount: number
          _failure: string
          _operation: string
          _reference: string
          _success: boolean
        }
        Returns: Json
      }
      booking_claim_payment_operation: {
        Args: {
          _amount: number
          _booking: string
          _card: string
          _interim: string
          _kind: string
          _parent: string
          _reason: string
          _reference: string
          _request: string
          _reservation: string
          _staff: string
        }
        Returns: Json
      }
      booking_customer_search: {
        Args: { _q: string }
        Returns: {
          address: string
          city: string
          country: string
          dob: string
          email: string
          first_name: string
          id: string
          last_name: string
          license_country: string
          license_expiry: string
          license_number: string
          mobile: string
          phone: string
          postcode: string
          state_province: string
          suburb: string
        }[]
      }
      booking_format_reservation_number: {
        Args: { _number: number; _prefix: string }
        Returns: string
      }
      booking_invoice_import_attempt: {
        Args: { _id: string; _item: string; _lease: string }
        Returns: boolean
      }
      booking_invoice_import_claim: {
        Args: { _id: string; _lease: string }
        Returns: boolean
      }
      booking_maintenance_save: {
        Args: { _data: Json; _id: string; _revision: number; _staff: string }
        Returns: number
      }
      booking_next_reservation_number: {
        Args: { _location: string }
        Returns: string
      }
      booking_rate_grid_save: {
        Args: { _location: string; _rates: Json; _season: string }
        Returns: number
      }
      booking_reservation_save: {
        Args: { _data: Json; _id: string }
        Returns: string
      }
      booking_reservation_save_pricing: {
        Args: { _id: string; _revision: number; _selection: Json }
        Returns: number
      }
      booking_save_directory: {
        Args: {
          _code: string
          _id: string
          _kind: string
          _name: string
          _settings: Json
        }
        Returns: string
      }
      booking_staff_active: { Args: { _user: string }; Returns: boolean }
      booking_staff_all_locations: { Args: { _user: string }; Returns: boolean }
      booking_staff_booking: {
        Args: { _booking: string; _permission?: string; _user: string }
        Returns: boolean
      }
      booking_staff_company_admin: { Args: { _user: string }; Returns: boolean }
      booking_staff_created_read: { Args: { _id: string }; Returns: Json }
      booking_staff_location: {
        Args: { _location: string; _user: string }
        Returns: boolean
      }
      booking_staff_login_allow: {
        Args: { _key: string; _limit: number }
        Returns: boolean
      }
      booking_staff_menu: {
        Args: { _key: string; _user: string }
        Returns: boolean
      }
      booking_staff_own_location: { Args: { _user: string }; Returns: string }
      booking_staff_permission: {
        Args: { _key: string; _user: string }
        Returns: boolean
      }
      booking_staff_save: {
        Args: { _actor: string; _data: Json; _revision: number; _user: string }
        Returns: number
      }
      booking_system_setup_save: {
        Args: { _id: string; _kind: string; _payload: Json; _revision: number }
        Returns: string
      }
      booking_validate_reservation_json: {
        Args: { _drivers: Json; _form: Json }
        Returns: undefined
      }
      broker_booking_cancel: {
        Args: { _booking: string; _broker: string; _reason: string }
        Returns: Json
      }
      broker_booking_save: {
        Args: {
          _age: number
          _branch: string
          _broker: string
          _candidates: string[]
          _collected: number
          _email: string
          _end: string
          _hash: string
          _name: string
          _payload: Json
          _phone: string
          _quote: Json
          _reference: string
          _start: string
        }
        Returns: Json
      }
      can_read_booking_file: { Args: { _name: string }; Returns: boolean }
      customer_has_booking: { Args: { _user_id: string }; Returns: boolean }
      fleet_save_vehicle: {
        Args: { _details: Json; _id: string; _vehicle: Json }
        Returns: string
      }
      get_user_email: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      interim_allow_submission: { Args: { _key: string }; Returns: boolean }
      interim_apply_payment: {
        Args: {
          _amount: number
          _attempt: string
          _currency: string
          _intent: string
          _order: string
          _status: string
        }
        Returns: Json
      }
      interim_claim_payment: {
        Args: {
          _method: string
          _reference: string
          _request_id: string
          _type: string
        }
        Returns: Json
      }
      interim_claim_rcm_refund: {
        Args: { _payment: string; _provider: string; _reason: string }
        Returns: Json
      }
      interim_finish_rcm_refund: {
        Args: { _reference: string; _refund: string }
        Returns: undefined
      }
      interim_rcm_booking_cancel: { Args: { _id: string }; Returns: undefined }
      interim_rcm_booking_save: {
        Args: {
          _customer_email: string
          _customer_name: string
          _customer_phone: string
          _dropoff_branch: string
          _end: string
          _id?: string
          _note: string
          _pickup_branch: string
          _reference: string
          _request_id: string
          _start: string
          _vehicle: string
        }
        Returns: Json
      }
      interim_staff_update: {
        Args: { _id: string; _note: string; _status: string }
        Returns: undefined
      }
      interim_submit: {
        Args: {
          _age: number
          _branch: string
          _candidates: string[]
          _email: string
          _end: string
          _name: string
          _phone: string
          _quote: Json
          _request_id: string
          _start: string
        }
        Returns: Json
      }
      interim_vehicle_update: {
        Args: {
          _blocked: boolean
          _reason: string
          _release_occupancy?: string
          _vehicle: string
        }
        Returns: undefined
      }
      is_admin_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      rcm_quote_allow_request: { Args: { _key: string }; Returns: boolean }
      track_quote_reminder: {
        Args: { _event: string; _id: string }
        Returns: undefined
      }
      update_booking_payment_status_by_reference: {
        Args: {
          _booking_reference?: string
          _booking_status: string
          _payment_intent_id?: string
          _payment_status: string
          _references: string[]
          _reservation_reference?: string
        }
        Returns: number
      }
      verify_quote_reminder_cron_token: {
        Args: { _token: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      document_status: "pending" | "approved" | "rejected"
      document_type:
        | "licence_front"
        | "licence_back"
        | "passport"
        | "proof_of_address"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
      document_status: ["pending", "approved", "rejected"],
      document_type: [
        "licence_front",
        "licence_back",
        "passport",
        "proof_of_address",
      ],
    },
  },
} as const
