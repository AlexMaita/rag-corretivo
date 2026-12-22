CREATE TABLE "editais" (
	"id" text PRIMARY KEY NOT NULL,
	"municipio" text NOT NULL,
	"orgao" text NOT NULL,
	"pregao" text NOT NULL,
	"assunto" text NOT NULL,
	"objeto" text NOT NULL,
	"publicado_em" date NOT NULL,
	"endereco" text NOT NULL,
	"arquivo" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paginas" (
	"edital" text NOT NULL,
	"numero" integer NOT NULL,
	"texto" text NOT NULL,
	CONSTRAINT "paginas_edital_numero_pk" PRIMARY KEY("edital","numero")
);
--> statement-breakpoint
CREATE TABLE "trechos_da_web" (
	"id" text PRIMARY KEY NOT NULL,
	"termo" text NOT NULL,
	"titulo" text NOT NULL,
	"endereco" text NOT NULL,
	"texto" text NOT NULL,
	"coletado_em" timestamp with time zone NOT NULL,
	"valido_ate" timestamp with time zone NOT NULL,
	"vetor" vector(768) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trechos_de_edital" (
	"id" text PRIMARY KEY NOT NULL,
	"edital" text NOT NULL,
	"pagina" integer NOT NULL,
	"inicio" integer NOT NULL,
	"fim" integer NOT NULL,
	"secao" text NOT NULL,
	"texto" text NOT NULL,
	"vetor" vector(768) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "paginas" ADD CONSTRAINT "paginas_edital_editais_id_fk" FOREIGN KEY ("edital") REFERENCES "public"."editais"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trechos_de_edital" ADD CONSTRAINT "trechos_de_edital_edital_pagina_paginas_edital_numero_fk" FOREIGN KEY ("edital","pagina") REFERENCES "public"."paginas"("edital","numero") ON DELETE cascade ON UPDATE no action;