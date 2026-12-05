import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ContractFields } from "@/components/contract-form";
import { createContract } from "../actions";

export default function NewContractPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-lg font-semibold">既存契約の登録(Word/PDF取り込み)</h1>
      <form action={createContract} className="space-y-4">
        <ContractFields />
        <label className="block space-y-1 text-sm">
          <span className="font-medium">契約書ファイル(.docx / .pdf、20MBまで)</span>
          <input type="file" name="file" accept=".docx,.pdf,.txt" className="block text-sm" />
        </label>
        <Button type="submit">登録</Button>
      </form>
    </Card>
  );
}
