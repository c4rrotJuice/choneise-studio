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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      assets: {
        Row: {
          created_at: string
          id: string
          meta: Json | null
          project_id: string | null
          type: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          meta?: Json | null
          project_id?: string | null
          type: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          meta?: Json | null
          project_id?: string | null
          type?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      business_client_contacts: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          email: string | null
          full_name: string
          id: string
          is_primary: boolean
          notes: string
          phone: string | null
          title: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name: string
          id?: string
          is_primary?: boolean
          notes?: string
          phone?: string | null
          title?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name?: string
          id?: string
          is_primary?: boolean
          notes?: string
          phone?: string | null
          title?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_client_contacts_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_client_interactions: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          details: string
          happened_at: string
          id: string
          kind: string
          subject: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          details?: string
          happened_at?: string
          id?: string
          kind: string
          subject: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          details?: string
          happened_at?: string
          id?: string
          kind?: string
          subject?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_client_interactions_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_clients: {
        Row: {
          billing_address: string | null
          client_name: string
          company_name: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          notes: string
          phone: string | null
          primary_contact_name: string | null
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          billing_address?: string | null
          client_name: string
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          notes?: string
          phone?: string | null
          primary_contact_name?: string | null
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          billing_address?: string | null
          client_name?: string
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          notes?: string
          phone?: string | null
          primary_contact_name?: string | null
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_clients_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_contract_portal_tokens: {
        Row: {
          contract_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
          workspace_id: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_contract_portal_tokens_workspace_id_contract_id_fkey"
            columns: ["workspace_id", "contract_id"]
            isOneToOne: false
            referencedRelation: "business_contracts"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_contract_signatures: {
        Row: {
          contract_id: string
          id: string
          signature_data: string
          signature_hash: string
          signed_at: string
          signer_email: string
          signer_ip: unknown
          signer_name: string
          terms_acknowledged: boolean
          user_agent: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          id?: string
          signature_data: string
          signature_hash: string
          signed_at?: string
          signer_email: string
          signer_ip?: unknown
          signer_name: string
          terms_acknowledged?: boolean
          user_agent?: string | null
          workspace_id: string
        }
        Update: {
          contract_id?: string
          id?: string
          signature_data?: string
          signature_hash?: string
          signed_at?: string
          signer_email?: string
          signer_ip?: unknown
          signer_name?: string
          terms_acknowledged?: boolean
          user_agent?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_contract_signatures_workspace_id_contract_id_fkey"
            columns: ["workspace_id", "contract_id"]
            isOneToOne: true
            referencedRelation: "business_contracts"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_contract_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          contract_id: string
          from_status: string | null
          id: string
          note: string
          to_status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          contract_id: string
          from_status?: string | null
          id?: string
          note?: string
          to_status: string
          workspace_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          contract_id?: string
          from_status?: string | null
          id?: string
          note?: string
          to_status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_contract_status_history_workspace_id_contract_id_fkey"
            columns: ["workspace_id", "contract_id"]
            isOneToOne: false
            referencedRelation: "business_contracts"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_contracts: {
        Row: {
          client_id: string
          content: NonNullable<Json>
          contract_type: string
          created_at: string
          created_by: string | null
          currency: string
          end_date: string | null
          id: string
          project_id: string | null
          proposal_id: string | null
          renewal_frequency: string | null
          sent_at: string | null
          signed_at: string | null
          start_date: string | null
          status: string
          template_id: string | null
          title: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content?: NonNullable<Json>
          contract_type?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          end_date?: string | null
          id?: string
          project_id?: string | null
          proposal_id?: string | null
          renewal_frequency?: string | null
          sent_at?: string | null
          signed_at?: string | null
          start_date?: string | null
          status?: string
          template_id?: string | null
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          client_id?: string
          content?: NonNullable<Json>
          contract_type?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          end_date?: string | null
          id?: string
          project_id?: string | null
          proposal_id?: string | null
          renewal_frequency?: string | null
          sent_at?: string | null
          signed_at?: string | null
          start_date?: string | null
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_contracts_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_contracts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_contracts_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_contracts_workspace_id_proposal_id_fkey"
            columns: ["workspace_id", "proposal_id"]
            isOneToOne: false
            referencedRelation: "business_proposals"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_contracts_workspace_id_template_id_fkey"
            columns: ["workspace_id", "template_id"]
            isOneToOne: false
            referencedRelation: "business_templates"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_documents: {
        Row: {
          byte_size: number
          client_id: string | null
          created_at: string
          created_by: string | null
          description: string
          file_name: string
          id: string
          mime_type: string
          project_id: string | null
          storage_path: string
          title: string
          updated_at: string
          upload_status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          file_name: string
          id?: string
          mime_type: string
          project_id?: string | null
          storage_path: string
          title: string
          updated_at?: string
          upload_status?: string
          workspace_id: string
        }
        Update: {
          byte_size?: number
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          file_name?: string
          id?: string
          mime_type?: string
          project_id?: string | null
          storage_path?: string
          title?: string
          updated_at?: string
          upload_status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_documents_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_documents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_documents_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_email_send_events: {
        Row: {
          created_at: string
          error_code: string | null
          event_key: string
          id: string
          provider_request_id: number | null
          recipient_email: string
          status: string
          subject: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_code?: string | null
          event_key: string
          id?: string
          provider_request_id?: number | null
          recipient_email: string
          status: string
          subject: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          error_code?: string | null
          event_key?: string
          id?: string
          provider_request_id?: number | null
          recipient_email?: string
          status?: string
          subject?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_email_send_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_expense_receipts: {
        Row: {
          byte_size: number
          created_at: string
          expense_id: string
          file_name: string
          id: string
          mime_type: string
          storage_path: string
          uploaded_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          created_at?: string
          expense_id: string
          file_name: string
          id?: string
          mime_type: string
          storage_path: string
          uploaded_by?: string | null
          workspace_id: string
        }
        Update: {
          byte_size?: number
          created_at?: string
          expense_id?: string
          file_name?: string
          id?: string
          mime_type?: string
          storage_path?: string
          uploaded_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_expense_receipts_workspace_id_expense_id_fkey"
            columns: ["workspace_id", "expense_id"]
            isOneToOne: true
            referencedRelation: "business_expenses"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_expenses: {
        Row: {
          amount: number
          category: string
          client_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string
          expense_date: string
          id: string
          notes: string
          project_id: string | null
          receipt_name: string | null
          receipt_path: string | null
          recurring_expense_id: string | null
          updated_at: string
          vendor: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          expense_date?: string
          id?: string
          notes?: string
          project_id?: string | null
          receipt_name?: string | null
          receipt_path?: string | null
          recurring_expense_id?: string | null
          updated_at?: string
          vendor?: string | null
          workspace_id: string
        }
        Update: {
          amount?: number
          category?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          expense_date?: string
          id?: string
          notes?: string
          project_id?: string | null
          receipt_name?: string | null
          receipt_path?: string | null
          recurring_expense_id?: string | null
          updated_at?: string
          vendor?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_expenses_recurring_fkey"
            columns: ["workspace_id", "recurring_expense_id"]
            isOneToOne: false
            referencedRelation: "business_recurring_expenses"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_expenses_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_expenses_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_expenses_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_invoice_items: {
        Row: {
          created_at: string
          currency: string
          description: string
          id: string
          invoice_id: string
          line_subtotal: number | null
          line_total: number | null
          quantity: number
          sort_order: number
          tax_amount: number | null
          tax_rate: number
          unit_price: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency: string
          description: string
          id?: string
          invoice_id: string
          line_subtotal?: never
          line_total?: never
          quantity?: number
          sort_order?: number
          tax_amount?: never
          tax_rate?: number
          unit_price?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          description?: string
          id?: string
          invoice_id?: string
          line_subtotal?: never
          line_total?: never
          quantity?: number
          sort_order?: number
          tax_amount?: never
          tax_rate?: number
          unit_price?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_invoice_items_workspace_id_invoice_id_fkey"
            columns: ["workspace_id", "invoice_id"]
            isOneToOne: false
            referencedRelation: "business_invoices"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_invoice_payments: {
        Row: {
          amount: number
          bank_charges: number
          created_at: string
          currency: string
          id: string
          invoice_id: string
          notes: string
          payment_date: string
          payment_method: string
          recorded_by: string | null
          reference_number: string | null
          tax_deducted_amount: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_charges?: number
          created_at?: string
          currency: string
          id?: string
          invoice_id: string
          notes?: string
          payment_date?: string
          payment_method?: string
          recorded_by?: string | null
          reference_number?: string | null
          tax_deducted_amount?: number
          workspace_id: string
        }
        Update: {
          amount?: number
          bank_charges?: number
          created_at?: string
          currency?: string
          id?: string
          invoice_id?: string
          notes?: string
          payment_date?: string
          payment_method?: string
          recorded_by?: string | null
          reference_number?: string | null
          tax_deducted_amount?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_invoice_payments_workspace_id_invoice_id_fkey"
            columns: ["workspace_id", "invoice_id"]
            isOneToOne: false
            referencedRelation: "business_invoices"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_invoice_portal_tokens: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          invoice_id: string
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          invoice_id: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          invoice_id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_invoice_portal_tokens_workspace_id_invoice_id_fkey"
            columns: ["workspace_id", "invoice_id"]
            isOneToOne: false
            referencedRelation: "business_invoices"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_invoice_settings: {
        Row: {
          default_payment_terms: string
          invoice_prefix: string
          next_invoice_number: number
          number_padding: number
          payment_instructions: string
          terms_and_conditions: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          default_payment_terms?: string
          invoice_prefix?: string
          next_invoice_number?: number
          number_padding?: number
          payment_instructions?: string
          terms_and_conditions?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          default_payment_terms?: string
          invoice_prefix?: string
          next_invoice_number?: number
          number_padding?: number
          payment_instructions?: string
          terms_and_conditions?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_invoice_settings_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_invoice_totals: {
        Row: {
          amount_paid: number
          balance: number | null
          currency: string
          invoice_id: string
          subtotal: number
          tax_total: number
          total_amount: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          balance?: never
          currency: string
          invoice_id: string
          subtotal?: number
          tax_total?: number
          total_amount?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          amount_paid?: number
          balance?: never
          currency?: string
          invoice_id?: string
          subtotal?: number
          tax_total?: number
          total_amount?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_invoice_totals_workspace_id_invoice_id_fkey"
            columns: ["workspace_id", "invoice_id"]
            isOneToOne: true
            referencedRelation: "business_invoices"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_invoices: {
        Row: {
          client_id: string
          contract_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          due_date: string | null
          due_reminder_sent_for: string | null
          id: string
          invoice_number: string
          issued_date: string
          notes: string
          paid_at: string | null
          payment_terms: string
          project_id: string | null
          recurring_invoice_id: string | null
          sent_at: string | null
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          due_reminder_sent_for?: string | null
          id?: string
          invoice_number: string
          issued_date?: string
          notes?: string
          paid_at?: string | null
          payment_terms?: string
          project_id?: string | null
          recurring_invoice_id?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          client_id?: string
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          due_reminder_sent_for?: string | null
          id?: string
          invoice_number?: string
          issued_date?: string
          notes?: string
          paid_at?: string | null
          payment_terms?: string
          project_id?: string | null
          recurring_invoice_id?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_invoices_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_invoices_workspace_id_contract_id_fkey"
            columns: ["workspace_id", "contract_id"]
            isOneToOne: false
            referencedRelation: "business_contracts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_invoices_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_invoices_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_invoices_workspace_id_recurring_invoice_id_fkey"
            columns: ["workspace_id", "recurring_invoice_id"]
            isOneToOne: false
            referencedRelation: "business_recurring_invoices"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_member_permissions: {
        Row: {
          can_create: boolean
          can_delete: boolean
          can_read: boolean
          can_update: boolean
          created_at: string
          module: string
          team_member_id: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          can_create?: boolean
          can_delete?: boolean
          can_read?: boolean
          can_update?: boolean
          created_at?: string
          module: string
          team_member_id: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          can_create?: boolean
          can_delete?: boolean
          can_read?: boolean
          can_update?: boolean
          created_at?: string
          module?: string
          team_member_id?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_member_permissions_workspace_id_team_member_id_fkey"
            columns: ["workspace_id", "team_member_id"]
            isOneToOne: false
            referencedRelation: "business_workspace_members"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_milestones: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string
          due_date: string | null
          id: string
          project_id: string
          sort_order: number
          status: string
          title: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string | null
          id?: string
          project_id: string
          sort_order?: number
          status?: string
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string | null
          id?: string
          project_id?: string
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_milestones_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_notes: {
        Row: {
          body: string
          client_id: string | null
          created_at: string
          created_by: string | null
          id: string
          pinned: boolean
          project_id: string | null
          title: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          pinned?: boolean
          project_id?: string | null
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          body?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          pinned?: boolean
          project_id?: string | null
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_notes_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_notes_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_notes_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_notifications: {
        Row: {
          actor_user_id: string | null
          body: string
          created_at: string
          dedupe_key: string | null
          event_type: string
          href: string
          id: string
          read_at: string | null
          recipient_user_id: string
          title: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          body?: string
          created_at?: string
          dedupe_key?: string | null
          event_type: string
          href: string
          id?: string
          read_at?: string | null
          recipient_user_id: string
          title: string
          workspace_id: string
        }
        Update: {
          actor_user_id?: string | null
          body?: string
          created_at?: string
          dedupe_key?: string | null
          event_type?: string
          href?: string
          id?: string
          read_at?: string | null
          recipient_user_id?: string
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_notifications_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_project_comments: {
        Row: {
          author_email: string
          author_name: string
          comment_type: string
          created_at: string
          id: string
          message: string
          portal_token_id: string
          project_id: string
          responded_at: string | null
          responded_by: string | null
          status: string
          studio_response: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          author_email: string
          author_name: string
          comment_type: string
          created_at?: string
          id?: string
          message: string
          portal_token_id: string
          project_id: string
          responded_at?: string | null
          responded_by?: string | null
          status?: string
          studio_response?: string | null
          workspace_id: string
        }
        Update: {
          author_email?: string
          author_name?: string
          comment_type?: string
          created_at?: string
          id?: string
          message?: string
          portal_token_id?: string
          project_id?: string
          responded_at?: string | null
          responded_by?: string | null
          status?: string
          studio_response?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_project_comments_workspace_id_portal_token_id_fkey"
            columns: ["workspace_id", "portal_token_id"]
            isOneToOne: false
            referencedRelation: "business_project_portal_tokens"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_project_comments_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_project_portal_tokens: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          last_used_at: string | null
          project_id: string
          revoked_at: string | null
          token_hash: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          last_used_at?: string | null
          project_id: string
          revoked_at?: string | null
          token_hash: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          last_used_at?: string | null
          project_id?: string
          revoked_at?: string | null
          token_hash?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_project_portal_tokens_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_projects: {
        Row: {
          billing_type: string
          budget_amount: number | null
          client_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string
          due_date: string | null
          id: string
          name: string
          start_date: string | null
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          billing_type?: string
          budget_amount?: number | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          due_date?: string | null
          id?: string
          name: string
          start_date?: string | null
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          billing_type?: string
          budget_amount?: number | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          due_date?: string | null
          id?: string
          name?: string
          start_date?: string | null
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_projects_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_projects_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_proposal_items: {
        Row: {
          created_at: string
          currency: string
          description: string
          id: string
          line_subtotal: number | null
          line_total: number | null
          proposal_id: string
          quantity: number
          sort_order: number
          tax_amount: number | null
          tax_rate: number
          unit_price: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency: string
          description: string
          id?: string
          line_subtotal?: never
          line_total?: never
          proposal_id: string
          quantity?: number
          sort_order?: number
          tax_amount?: never
          tax_rate?: number
          unit_price?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          description?: string
          id?: string
          line_subtotal?: never
          line_total?: never
          proposal_id?: string
          quantity?: number
          sort_order?: number
          tax_amount?: never
          tax_rate?: number
          unit_price?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_proposal_items_workspace_id_proposal_id_fkey"
            columns: ["workspace_id", "proposal_id"]
            isOneToOne: false
            referencedRelation: "business_proposals"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_proposal_portal_tokens: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          last_used_at: string | null
          proposal_id: string
          revoked_at: string | null
          token_hash: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          last_used_at?: string | null
          proposal_id: string
          revoked_at?: string | null
          token_hash: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          last_used_at?: string | null
          proposal_id?: string
          revoked_at?: string | null
          token_hash?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_proposal_portal_tokens_workspace_id_proposal_id_fkey"
            columns: ["workspace_id", "proposal_id"]
            isOneToOne: false
            referencedRelation: "business_proposals"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_proposal_responses: {
        Row: {
          author_email: string | null
          author_name: string
          created_at: string
          id: string
          message: string
          proposal_id: string
          response_type: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          author_email?: string | null
          author_name: string
          created_at?: string
          id?: string
          message?: string
          proposal_id: string
          response_type: string
          workspace_id: string
        }
        Update: {
          author_email?: string | null
          author_name?: string
          created_at?: string
          id?: string
          message?: string
          proposal_id?: string
          response_type?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_proposal_responses_workspace_id_proposal_id_fkey"
            columns: ["workspace_id", "proposal_id"]
            isOneToOne: false
            referencedRelation: "business_proposals"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_proposal_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          from_status: string | null
          id: string
          note: string
          proposal_id: string
          to_status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: string
          note?: string
          proposal_id: string
          to_status: string
          workspace_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: string
          note?: string
          proposal_id?: string
          to_status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_proposal_status_history_workspace_id_proposal_id_fkey"
            columns: ["workspace_id", "proposal_id"]
            isOneToOne: false
            referencedRelation: "business_proposals"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_proposals: {
        Row: {
          client_id: string
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          currency: string
          id: string
          project_id: string | null
          responded_at: string | null
          sent_at: string | null
          status: string
          template_id: string | null
          title: string
          updated_at: string
          valid_until: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          project_id?: string | null
          responded_at?: string | null
          sent_at?: string | null
          status?: string
          template_id?: string | null
          title: string
          updated_at?: string
          valid_until?: string | null
          workspace_id: string
        }
        Update: {
          client_id?: string
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          project_id?: string | null
          responded_at?: string | null
          sent_at?: string | null
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
          valid_until?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_proposals_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_proposals_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_proposals_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_proposals_workspace_id_template_id_fkey"
            columns: ["workspace_id", "template_id"]
            isOneToOne: false
            referencedRelation: "business_templates"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_public_lead_rate_limits: {
        Row: {
          ip_digest: string
          submission_count: number
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          ip_digest: string
          submission_count: number
          updated_at?: string
          window_started_at: string
        }
        Update: {
          ip_digest?: string
          submission_count?: number
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      business_public_leads: {
        Row: {
          company: string
          converted_client_id: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          message: string
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          company?: string
          converted_client_id?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          message: string
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          company?: string
          converted_client_id?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          message?: string
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_public_leads_workspace_id_converted_client_id_fkey"
            columns: ["workspace_id", "converted_client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_public_leads_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_recurring_expenses: {
        Row: {
          amount: number
          category: string
          client_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string
          end_date: string | null
          frequency: string
          id: string
          is_active: boolean
          last_generated_expense_id: string | null
          name: string
          next_run_date: string
          project_id: string | null
          start_date: string
          updated_at: string
          vendor: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          end_date?: string | null
          frequency: string
          id?: string
          is_active?: boolean
          last_generated_expense_id?: string | null
          name: string
          next_run_date: string
          project_id?: string | null
          start_date: string
          updated_at?: string
          vendor?: string | null
          workspace_id: string
        }
        Update: {
          amount?: number
          category?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          end_date?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          last_generated_expense_id?: string | null
          name?: string
          next_run_date?: string
          project_id?: string | null
          start_date?: string
          updated_at?: string
          vendor?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_recurring_expenses_last_generated_fkey"
            columns: ["workspace_id", "last_generated_expense_id"]
            isOneToOne: false
            referencedRelation: "business_expenses"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_recurring_expenses_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_recurring_expenses_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_recurring_expenses_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_recurring_invoice_items: {
        Row: {
          created_at: string
          currency: string
          description: string
          id: string
          quantity: number
          recurring_invoice_id: string
          sort_order: number
          tax_rate: number
          unit_price: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency: string
          description: string
          id?: string
          quantity?: number
          recurring_invoice_id: string
          sort_order?: number
          tax_rate?: number
          unit_price?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          description?: string
          id?: string
          quantity?: number
          recurring_invoice_id?: string
          sort_order?: number
          tax_rate?: number
          unit_price?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_recurring_invoice_it_workspace_id_recurring_invoi_fkey"
            columns: ["workspace_id", "recurring_invoice_id"]
            isOneToOne: false
            referencedRelation: "business_recurring_invoices"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_recurring_invoices: {
        Row: {
          auto_send: boolean
          client_id: string
          created_at: string
          created_by: string | null
          currency: string
          day_of_month: number
          end_date: string | null
          frequency: string
          id: string
          is_active: boolean
          last_generated_invoice_id: string | null
          next_run_date: string
          notes: string
          payment_terms: string
          project_id: string | null
          start_date: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          auto_send?: boolean
          client_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          day_of_month: number
          end_date?: string | null
          frequency: string
          id?: string
          is_active?: boolean
          last_generated_invoice_id?: string | null
          next_run_date: string
          notes?: string
          payment_terms?: string
          project_id?: string | null
          start_date: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          auto_send?: boolean
          client_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          day_of_month?: number
          end_date?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          last_generated_invoice_id?: string | null
          next_run_date?: string
          notes?: string
          payment_terms?: string
          project_id?: string | null
          start_date?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_recurring_invoices_last_generated_fkey"
            columns: ["workspace_id", "last_generated_invoice_id"]
            isOneToOne: false
            referencedRelation: "business_invoices"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_recurring_invoices_workspace_id_client_id_fkey"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "business_clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_recurring_invoices_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_recurring_invoices_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_tasks: {
        Row: {
          assigned_member_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string
          due_date: string | null
          id: string
          milestone_id: string | null
          priority: string
          project_id: string | null
          sort_order: number
          status: string
          title: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_member_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string | null
          id?: string
          milestone_id?: string | null
          priority?: string
          project_id?: string | null
          sort_order?: number
          status?: string
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          assigned_member_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string | null
          id?: string
          milestone_id?: string | null
          priority?: string
          project_id?: string | null
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_tasks_workspace_id_assigned_member_id_fkey"
            columns: ["workspace_id", "assigned_member_id"]
            isOneToOne: false
            referencedRelation: "business_workspace_members"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_tasks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_tasks_workspace_id_milestone_id_project_id_fkey"
            columns: ["workspace_id", "milestone_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_milestones"
            referencedColumns: ["workspace_id", "id", "project_id"]
          },
          {
            foreignKeyName: "business_tasks_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_templates: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          kind: string
          name: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          kind: string
          name: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          kind?: string
          name?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_templates_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_time_entries: {
        Row: {
          billable: boolean
          created_at: string
          created_by: string | null
          description: string
          duration_seconds: number
          ended_at: string | null
          entry_date: string
          id: string
          project_id: string | null
          started_at: string | null
          task_id: string | null
          team_member_id: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          billable?: boolean
          created_at?: string
          created_by?: string | null
          description?: string
          duration_seconds: number
          ended_at?: string | null
          entry_date?: string
          id?: string
          project_id?: string | null
          started_at?: string | null
          task_id?: string | null
          team_member_id?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          billable?: boolean
          created_at?: string
          created_by?: string | null
          description?: string
          duration_seconds?: number
          ended_at?: string | null
          entry_date?: string
          id?: string
          project_id?: string | null
          started_at?: string | null
          task_id?: string | null
          team_member_id?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_time_entries_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_time_entries_workspace_id_project_id_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_time_entries_workspace_id_task_id_project_id_fkey"
            columns: ["workspace_id", "task_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_tasks"
            referencedColumns: ["workspace_id", "id", "project_id"]
          },
          {
            foreignKeyName: "business_time_entries_workspace_id_team_member_id_fkey"
            columns: ["workspace_id", "team_member_id"]
            isOneToOne: false
            referencedRelation: "business_workspace_members"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      business_workspace_members: {
        Row: {
          can_view_financials: boolean
          created_at: string
          email_notifications_enabled: boolean
          id: string
          invited_by: string | null
          invited_email: string | null
          role: string
          status: string
          updated_at: string
          user_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          can_view_financials?: boolean
          created_at?: string
          email_notifications_enabled?: boolean
          id?: string
          invited_by?: string | null
          invited_email?: string | null
          role?: string
          status?: string
          updated_at?: string
          user_id?: string | null
          workspace_id: string
        }
        Update: {
          can_view_financials?: boolean
          created_at?: string
          email_notifications_enabled?: boolean
          id?: string
          invited_by?: string | null
          invited_email?: string | null
          role?: string
          status?: string
          updated_at?: string
          user_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "business_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_workspaces: {
        Row: {
          created_at: string
          default_currency: string
          email_notifications_enabled: boolean
          id: string
          name: string
          owner_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_currency?: string
          email_notifications_enabled?: boolean
          id?: string
          name?: string
          owner_user_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_currency?: string
          email_notifications_enabled?: boolean
          id?: string
          name?: string
          owner_user_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      experiments: {
        Row: {
          created_at: string
          description: string
          id: string
          project_id: string
          result: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          project_id: string
          result?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          project_id?: string
          result?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "experiments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_tags: {
        Row: {
          project_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          project_id: string
          tag_id: string
        }
        Update: {
          project_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_tags_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          body: string | null
          created_at: string
          description: string | null
          hosting_stack: Json | null
          id: string
          kind: string | null
          portfolio_category: string
          public: boolean | null
          slug: string
          status: string
          summary: string | null
          tech_stack: Json | null
          title: string
          updated_at: string
          updates_future_plans: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          description?: string | null
          hosting_stack?: Json | null
          id?: string
          kind?: string | null
          portfolio_category?: string
          public?: boolean | null
          slug: string
          status?: string
          summary?: string | null
          tech_stack?: Json | null
          title: string
          updated_at?: string
          updates_future_plans?: string | null
          version?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          description?: string | null
          hosting_stack?: Json | null
          id?: string
          kind?: string | null
          portfolio_category?: string
          public?: boolean | null
          slug?: string
          status?: string
          summary?: string | null
          tech_stack?: Json | null
          title?: string
          updated_at?: string
          updates_future_plans?: string | null
          version?: string | null
        }
        Relationships: []
      }
      tags: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      updates: {
        Row: {
          content: string
          created_at: string
          id: string
          project_id: string
          published: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          id?: string
          project_id: string
          published?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          project_id?: string
          published?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "updates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      business_advance_recurring_date: {
        Args: {
          _current_date: string
          _day_of_month: number
          _frequency: string
        }
        Returns: string
      }
      business_can_manage_team: {
        Args: { _workspace_id: string }
        Returns: boolean
      }
      business_can_view_financials: {
        Args: { _workspace_id: string }
        Returns: boolean
      }
      business_claim_workspace_invites: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      business_convert_public_lead: {
        Args: { _lead_id: string }
        Returns: string
      }
      business_create_invoice: {
        Args: {
          _client_id: string
          _contract_id?: string
          _currency: string
          _due_date?: string
          _issued_date?: string
          _items: Json
          _notes?: string
          _payment_terms?: string
          _project_id?: string
          _workspace_id: string
        }
        Returns: string
      }
      business_discard_document_upload: {
        Args: { _document_id: string }
        Returns: boolean
      }
      business_ensure_workspace: {
        Args: { _workspace_name?: string }
        Returns: string
      }
      business_escape_email_html: { Args: { _value: string }; Returns: string }
      business_finalize_document_upload: {
        Args: { _document_id: string; _storage_path: string }
        Returns: boolean
      }
      business_generate_invoice_number: {
        Args: { _workspace_id: string }
        Returns: string
      }
      business_generate_recurring_expense: {
        Args: { _schedule_id: string }
        Returns: string
      }
      business_generate_recurring_invoice: {
        Args: { _schedule_id: string }
        Returns: string
      }
      business_get_email_notifications: {
        Args: { _workspace_id: string }
        Returns: boolean
      }
      business_has_permission: {
        Args: { _action: string; _module: string; _workspace_id: string }
        Returns: boolean
      }
      business_notify_workspace_owner: {
        Args: {
          _body: string
          _event_type: string
          _href: string
          _title: string
          _workspace_id: string
        }
        Returns: undefined
      }
      business_portal_contract: { Args: { _token_hash: string }; Returns: Json }
      business_portal_invoice: { Args: { _token_hash: string }; Returns: Json }
      business_portal_project: { Args: { _token_hash: string }; Returns: Json }
      business_portal_project_comment: {
        Args: {
          _author_email: string
          _author_name: string
          _comment_type: string
          _message: string
          _token_hash: string
        }
        Returns: Json
      }
      business_portal_proposal: { Args: { _token_hash: string }; Returns: Json }
      business_portal_respond_to_proposal: {
        Args: {
          _author_email: string
          _author_name: string
          _message: string
          _response_type: string
          _token_hash: string
        }
        Returns: Json
      }
      business_portal_sign_contract: {
        Args: {
          _signature_data: string
          _signature_hash: string
          _signer_email: string
          _signer_name: string
          _terms_acknowledged: boolean
          _token_hash: string
        }
        Returns: Json
      }
      business_process_overdue_task_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      business_process_scheduled_workflows: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      business_record_invoice_payment: {
        Args: {
          _amount: number
          _bank_charges?: number
          _currency: string
          _invoice_id: string
          _notes?: string
          _payment_date?: string
          _payment_method?: string
          _reference_number?: string
          _tax_deducted_amount?: number
        }
        Returns: string
      }
      business_send_email: {
        Args: {
          _event_key: string
          _html_body: string
          _recipient_email: string
          _subject: string
          _text_body: string
          _workspace_id: string
        }
        Returns: boolean
      }
      business_set_email_notifications: {
        Args: { _enabled: boolean; _workspace_id: string }
        Returns: boolean
      }
      business_submit_public_lead: {
        Args: {
          _company: string
          _email: string
          _full_name: string
          _ip_digest: string
          _message: string
          _website: string
        }
        Returns: boolean
      }
      business_workspace_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
