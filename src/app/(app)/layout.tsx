import { Suspense } from "react";
import { Sidebar, TabBar } from "@/components/shell/sidebar";
import { SignOutItem } from "@/components/shell/sign-out-item";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Sidebar
        footer={
          <Suspense fallback={null}>
            <SignOutItem />
          </Suspense>
        }
      />
      <div className="flex min-h-full flex-1 flex-col pb-[calc(var(--tab-bar)+var(--tab-bar-inset))] transition-[padding] duration-200 ease-out md:pb-0 md:pl-60 md:sidebar-collapsed:pl-[4.5rem]">
        {children}
      </div>
      <TabBar />
    </>
  );
}
