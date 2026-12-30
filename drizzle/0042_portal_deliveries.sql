-- The client answers a delivery from their own portal: reads what was sent for approval, opens its files, and
-- approves or asks for changes. Part of «briefs» (requests and their results). Portal users get no policy on
-- marketing_ideas: these functions return and change only what the client may see and decide.

-- What was sent to this client for approval (no ratings, lab results or owner)
CREATE OR REPLACE FUNCTION private.portal_deliveries(clid uuid)
RETURNS TABLE (id uuid, title jsonb, format jsonb, delivery jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT i.id, i.title, i.format, i.delivery
  FROM public.marketing_ideas i
  WHERE i.client_id = clid AND i.stage = 'delivery' AND jsonb_typeof(i.delivery) = 'object' AND private.client_allows(clid, 'briefs')
  ORDER BY i.delivery ->> 'sentOn' DESC, i.created_at DESC
$$;
--> statement-breakpoint

-- Is this stored file part of a delivery sent to the caller?
CREATE OR REPLACE FUNCTION private.portal_delivery_file(p_company uuid, p_path text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.client_users cu
    JOIN public.marketing_ideas i ON i.client_id = cu.client_id
    WHERE cu.user_id = (SELECT private.uid())
      AND i.company_id = p_company AND i.stage = 'delivery'
      AND i.delivery -> 'files' @> jsonb_build_array(jsonb_build_object('path', p_path))
      AND private.client_allows(i.client_id, 'briefs')
  )
$$;
--> statement-breakpoint

-- The client's answer. p_rounds and p_files say what the client was looking at: if the team sent something else
-- meanwhile, or it was already answered, nothing changes and the answer is 'conflict'.
CREATE OR REPLACE FUNCTION private.answer_delivery(p_idea uuid, p_approve boolean, p_feedback text, p_rounds integer, p_files text[])
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  idea public.marketing_ideas%ROWTYPE;
  words text := left(btrim(coalesce(p_feedback, '')), 1000);
  rounds integer;
  files text[];
BEGIN
  SELECT * INTO idea FROM public.marketing_ideas i
    WHERE i.id = p_idea AND i.stage = 'delivery' AND jsonb_typeof(i.delivery) = 'object' AND private.client_allows(i.client_id, 'briefs')
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;
  rounds := coalesce((idea.delivery ->> 'rounds')::integer, 0);
  files := ARRAY(SELECT f ->> 'id' FROM jsonb_array_elements(coalesce(idea.delivery -> 'files', '[]'::jsonb)) f);
  IF p_approve IS NULL OR cardinality(files) = 0 OR (NOT p_approve AND words = '') THEN
    RETURN 'invalid';
  END IF;
  IF idea.delivery ->> 'status' <> 'awaiting' OR rounds IS DISTINCT FROM p_rounds
     OR p_files IS NULL OR NOT (files <@ p_files AND p_files <@ files) THEN
    RETURN 'conflict';
  END IF;

  UPDATE public.marketing_ideas SET delivery = idea.delivery || CASE
      WHEN p_approve THEN jsonb_build_object('status', 'approved', 'answeredBy', 'client')
      ELSE jsonb_build_object('status', 'changes', 'answeredBy', 'client', 'rounds', rounds + 1, 'feedback', jsonb_build_object('ar', words, 'en', words))
    END
    WHERE id = idea.id;
  -- A change request is one revision on the production task (as in updateIdea)
  IF NOT p_approve AND idea.task_id IS NOT NULL THEN
    UPDATE public.tasks SET revisions = revisions + 1 WHERE id = idea.task_id;
  END IF;
  -- Portal users cannot write events themselves
  INSERT INTO public.events (company_id, type, source, severity, payload)
    VALUES (idea.company_id, CASE WHEN p_approve THEN 'delivery.approved' ELSE 'delivery.changes_requested' END, 'user', 'info',
            jsonb_build_object('ideaId', idea.id, 'clientId', idea.client_id));
  RETURN 'ok';
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.portal_deliveries(uuid), private.portal_delivery_file(uuid, text), private.answer_delivery(uuid, boolean, text, integer, text[]) FROM PUBLIC, anon;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION private.portal_deliveries(uuid), private.portal_delivery_file(uuid, text), private.answer_delivery(uuid, boolean, text, integer, text[]) TO authenticated;
