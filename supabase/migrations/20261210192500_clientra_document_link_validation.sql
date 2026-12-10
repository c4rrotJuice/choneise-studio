-- Keep linked document records within the same client/project relationship.
CREATE TRIGGER business_documents_validate_project
  BEFORE INSERT OR UPDATE OF workspace_id, client_id, project_id ON public.business_documents
  FOR EACH ROW EXECUTE FUNCTION public.business_validate_client_project_link();
