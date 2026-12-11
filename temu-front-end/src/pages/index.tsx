import { Inter } from "next/font/google";
import { Button } from "@heroui/react";
import PageHead from "@/components/commons/pageHead";

const inter = Inter({ subsets: ["latin"] });

export default function Home() {
  return (
    <main
      className={`flex min-h-screen flex-col items-center justify-center gap-4 p-24 ${inter.className}`}
    >
      <PageHead title="Home"></PageHead>
      <h1 className="text-2xl font-bold">Hello World</h1>
      <Button onPress={() => alert("HeroUI jalan!")} variant="primary">Test HeroUI</Button>
    </main>
  );
}
