import { createClient } from '@supabase/supabase-js'

// Chave publicável: feita para ficar no navegador. Quem protege os dados são as
// permissões (RLS) do banco — cada usuário só vê a empresa de que é membro.
const SUPABASE_URL = 'https://wugwktqtqvhdwdxttnug.supabase.co'
const SUPABASE_KEY = 'sb_publishable_rtn2_JGv51kScpwHZKKEqg_oVKgSC1P'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
