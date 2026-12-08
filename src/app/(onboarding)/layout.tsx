import OnboardingShell from "@/modules/business-profile/ui/onboarding-shell";

// never redirects: the page checks its own session, like every dashboard page
const OnboardingLayout = ({ children }: LayoutProps<"/">) => <OnboardingShell>{children}</OnboardingShell>;

export default OnboardingLayout;
