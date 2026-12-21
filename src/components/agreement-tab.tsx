import { AgreementView } from "@/components/agreement-view";
import { useProject } from "@/components/project-shell";

/**
 * The Agreement tab: the project's agreement (items, commercials, change requests) inside the project shell. The shell
 * owns the heading and header, so after a status change this asks it to reload its copy of the project.
 */
export function AgreementTab() {
  const { project, refresh } = useProject();
  return <AgreementView id={project.id} onChanged={refresh} />;
}
