-- Optional DOBBY family catalog correction for the reviewed second House question.
-- No table rows, RPC signatures, RLS policies, feature flags, or grants are changed.
-- The current and previous clients remain compatible with this RPC afterward.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';

DO $preflight$
DECLARE wrapper regprocedure:=to_regprocedure('public.dobby_v7_update_magic(text,jsonb,bigint,uuid)');
 target regprocedure:=to_regprocedure('dobby_socle_private.child_magic_write_native(text,jsonb,bigint,uuid)');
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' OR wrapper IS NULL OR target IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=wrapper AND proowner='dobby_socle_writer'::regrole AND prosecdef
   AND md5(replace(prosrc,chr(13),''))='e31a632056b24ba81ac6ce4532a442a2'
 ) OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=target AND proowner='dobby_socle_writer'::regrole AND prosecdef
   AND proconfig=ARRAY['search_path=""']
   AND md5(replace(prosrc,chr(13),'')) IN ('c16ddf78c573ffda347191c26ceb988c','6d46868c03924909e82740f6e4465377')
 ) THEN RAISE EXCEPTION 'D-Q2 : définition du RPC familial installée différente de la référence ; aucun changement'; END IF;
 IF pg_has_role('postgres','dobby_socle_writer','SET') OR pg_has_role('postgres','dobby_socle_writer','USAGE')
 OR has_schema_privilege('dobby_socle_writer','dobby_socle_private','CREATE')
 OR NOT pg_has_role('postgres','dobby_socle_writer','USAGE WITH ADMIN OPTION')
 OR NOT has_function_privilege('authenticated',wrapper,'EXECUTE')
 OR has_function_privilege('authenticated',target,'EXECUTE')
 OR has_function_privilege('anon',target,'EXECUTE') OR has_function_privilege('service_role',target,'EXECUTE') THEN
  RAISE EXCEPTION 'D-Q2 : propriété ou privilèges du RPC familial différents de la référence ; aucun changement';
 END IF;
END $preflight$;

-- Use the existing maintenance role in this transaction, then close it again.
GRANT dobby_socle_writer TO postgres WITH INHERIT TRUE, SET TRUE;
GRANT CREATE ON SCHEMA dobby_socle_private TO dobby_socle_writer;
DO $patch$
DECLARE target regprocedure:='dobby_socle_private.child_magic_write_native(text,jsonb,bigint,uuid)'::regprocedure;
 definition text; body_hash text; original_acl aclitem[];
BEGIN
 SELECT md5(replace(prosrc,chr(13),'')),proacl INTO body_hash,original_acl FROM pg_proc WHERE oid=target;
 IF body_hash='6d46868c03924909e82740f6e4465377' THEN RETURN; END IF;
 definition:=pg_get_functiondef(target);
 definition:=replace(definition,
  $old$p_values->>('magic'||kind||'Algorithm')<>'e06-v1'$old$,
  $new$(p_values->>('magic'||kind||'Algorithm')<>'e06-v1' AND (kind<>'House' OR p_values->>('magic'||kind||'Algorithm')<>'e06-v2'))$new$);
 definition:=replace(definition,
  $old$jsonb_build_object(algorithmkey,'e06-v1')$old$,
  $new$jsonb_build_object(algorithmkey,p_values->>('magic'||kind||'Algorithm'))$new$);
 EXECUTE definition;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=target AND proowner='dobby_socle_writer'::regrole AND prosecdef
  AND proacl IS NOT DISTINCT FROM original_acl AND md5(replace(prosrc,chr(13),''))='6d46868c03924909e82740f6e4465377') THEN
  RAISE EXCEPTION 'D-Q2 : vérification de la définition ou des droits échouée ; transaction annulée';
 END IF;
END $patch$;
REVOKE CREATE ON SCHEMA dobby_socle_private FROM dobby_socle_writer;
REVOKE dobby_socle_writer FROM postgres GRANTED BY postgres;
DO $closure$
BEGIN
 IF pg_has_role('postgres','dobby_socle_writer','SET') OR pg_has_role('postgres','dobby_socle_writer','USAGE')
 OR has_schema_privilege('dobby_socle_writer','dobby_socle_private','CREATE') THEN
  RAISE EXCEPTION 'D-Q2 : privilèges de maintenance non refermés ; transaction annulée';
 END IF;
END $closure$;
COMMIT;
