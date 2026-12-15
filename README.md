# Gestor de Licitações – MedEstetic

Sistema gerencial interno de licitações: agenda e cotação, atas e saldo item a item, empenhos, entregas, cobranças, relatórios e equipe.

- **Site:** publicado pelo GitHub Pages a partir da branch `main`.
- **Banco de dados:** Supabase (projeto `medestetic-gerencial`, região São Paulo). O código só tem a chave **pública**; os dados ficam protegidos por login e por regras de acesso (RLS). Só entra quem está cadastrado em **Equipe e acessos**.
- **Estrutura do banco:** `sql/schema.sql` (tabelas, saldo calculado, histórico de alterações e regras de acesso).
- **Backup:** em Relatórios, botão "Baixar backup completo (Excel)".

Os dados da empresa **não** ficam neste repositório.
