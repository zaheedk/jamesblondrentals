ALTER TABLE public.booking_system_setup DROP CONSTRAINT booking_system_setup_kind_check;
ALTER TABLE public.booking_system_setup ADD CONSTRAINT booking_system_setup_kind_check CHECK (kind IN ('season','rate_band','rate','extra_fee','mileage','tender','card_type','state','rental_source','referral','area','cancellation_reason','note_subject','quote_status','country'));
CREATE UNIQUE INDEX booking_setup_country_name_idx ON public.booking_system_setup(lower(trim(name))) WHERE kind='country';
CREATE UNIQUE INDEX booking_setup_country_default_idx ON public.booking_system_setup((data->>'is_default')) WHERE kind='country' AND active AND data->>'is_default'='true';
DO $patch$
DECLARE fn text;
BEGIN
 SELECT pg_get_functiondef('public.booking_system_setup_save(text,uuid,integer,jsonb)'::regprocedure) INTO fn;
 IF position('spec:=specs->_kind;' IN fn)=0 OR position('IF _kind=''referral''' IN fn)=0 THEN RAISE EXCEPTION 'Setup save definition changed; review before extending'; END IF;
 fn:=replace(fn,'spec:=specs->_kind;', 'specs:=specs || ''{"country":{"code":false,"fields":{"tax_name":{"type":"text"},"tax_rate":{"type":"number","required":true,"min":0,"max":100},"documents_culture":{"type":"text"},"system_culture":{"type":"text"},"is_default":{"type":"boolean"}}}}''::jsonb; spec:=specs->_kind;');
 fn:=replace(fn,'IF _kind=''referral''', 'IF _kind=''country'' THEN
 IF (d->>''tax_rate'')::numeric>0 AND trim(coalesce(d->>''tax_name'',''''))='''' THEN RAISE EXCEPTION ''Set a sales tax name for a non-zero tax rate''; END IF;
 IF (d->>''is_default'')::boolean AND NOT enabled THEN RAISE EXCEPTION ''The default country must be active''; END IF;
 IF EXISTS(SELECT 1 FROM public.booking_system_setup WHERE kind=''country'' AND id<>_id AND lower(trim(name))=lower(nm)) THEN RAISE EXCEPTION ''Country already exists''; END IF;
 IF enabled AND (d->>''is_default'')::boolean AND EXISTS(SELECT 1 FROM public.booking_system_setup WHERE kind=''country'' AND active AND id<>_id AND data->>''is_default''=''true'') THEN RAISE EXCEPTION ''Clear the existing default country before selecting another''; END IF;
 END IF;
 IF _kind=''referral''');
 EXECUTE fn;
END $patch$;
REVOKE ALL ON FUNCTION public.booking_system_setup_save(text,uuid,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.booking_system_setup_save(text,uuid,integer,jsonb) TO authenticated,service_role;
WITH source AS (
 SELECT string_to_array(line,'|') AS c FROM regexp_split_to_table(trim($countries$
1|New Zealand|GST|15.0|en-NZ|true
2|Afghanistan||0.0||false
3|Algeria||0.0|ar-LB|false
4|Angola||0.0||false
5|Antarctica||0.0||false
6|Argentina||0.0||false
7|Australia|GST|10.0|en-AU|false
8|Austria||0.0||false
9|Azerbaijan||0.0||false
10|Bangladesh||0.0||false
11|Belarus||0.0||false
12|Belgium||0.0|fr-BE|false
13|Belize||0.0|en-BZ|false
14|Bermuda||0.0||false
15|Bhutan||0.0||false
16|Botswana||0.0||false
17|Brazil||0.0|pt-BR|false
18|Brunei||0.0||false
19|Bulgaria||0.0||false
20|Burma||0.0||false
21|Burundi||0.0||false
22|Cambodia||0.0|km-KH|false
23|Cameroon||0.0||false
24|Canada||0.0|en-CA|false
25|Cayman Islands||0.0||false
26|Chad||0.0||false
27|Chile||0.0|es-CL|false
28|China||0.0|zh-CN|false
29|Christmas Island||0.0||false
30|Colombia||0.0|es-CO|false
31|Comoros||0.0||false
32|Cook Islands||0.0|en-CK|false
33|Costa Rica||0.0|es-CR|false
34|Cote d'Ivoire||0.0||false
35|Croatia||0.0|hr-HR|false
36|Cuba||0.0||false
37|Cyprus||0.0||false
38|Czech Republic||0.0|cs-CZ|false
39|Denmark||0.0|da-DK|false
40|Djibouti||0.0||false
41|Dominica||0.0||false
42|Dominican Republic||0.0|es-DO|false
43|Ecuador||0.0|es-EC|false
44|Egypt||0.0||false
45|Eritrea||0.0||false
46|Estonia||0.0|et-EE|false
47|Ethiopia||0.0||false
48|Fiji||0.0|fj-FJ|false
49|Finland||0.0|fi-FI|false
50|France||0.0|fr-FR|false
51|Gabon||0.0||false
52|Georgia||0.0|ka-GE|false
53|Germany||0.0|de-DE|false
54|Ghana||0.0||false
55|Gibraltar||0.0||false
56|Greece||0.0|el-GR|false
57|Greenland||0.0|kl-GL|false
58|Grenada||0.0||false
59|Guadeloupe||0.0||false
60|Guam||0.0||false
61|Guatemala||0.0|hu-HU|false
62|Guernsey||0.0||false
63|Guinea||0.0||false
64|Guyana||0.0||false
65|Haiti||0.0||false
66|Honduras||0.0||false
67|Hong Kong||0.0||false
68|Howland Island||0.0||false
69|Hungary||0.0|fr-FR|false
70|Iceland||0.0||false
71|India||0.0|hi-IN|false
72|Indian Ocean||0.0||false
73|Indonesia||0.0|id-ID|false
74|Iran||0.0|fa-IR|false
75|Iraq||0.0|ar-IQ|false
76|Ireland||0.0|en-IE|false
77|Israel||0.0|he-IL|false
78|Italy||0.0|it-IT|false
79|Jamaica||0.0|en-JM|false
80|Jan Mayen||0.0||false
81|Japan||0.0|ja-JP|false
82|Jarvis Island||0.0||false
83|Jersey||0.0||false
84|Johnston Atoll||0.0||false
85|Jordan||0.0|ar-JO|false
86|Kazakhstan||0.0||false
87|Kenya||0.0||false
88|Kingman Reef||0.0||false
89|Kiribati||0.0||false
90|Korea, North||0.0||false
91|Korea, South||0.0||false
92|Kuwait||0.0||false
93|Kyrgyzstan||0.0||false
94|Laos||0.0||false
95|Latvia||0.0||false
96|Lebanon||0.0|ar-LY|false
97|Lesotho||0.0||false
98|Liberia||0.0||false
99|Libya||0.0||false
100|Liechtenstein||0.0||false
101|Lithuania||0.0||false
102|Luxembourg||0.0|lb-LU|false
103|Macau||0.0||false
104|Madagascar||0.0||false
105|Malawi||0.0||false
106|Malaysia||0.0|en-MY|false
107|Maldives||0.0||false
108|Mali||0.0||false
109|Malta||0.0||false
110|Martinique||0.0||false
111|Mauritania||0.0||false
112|Mauritius||0.0|en-MU|false
113|Mayotte||0.0||false
114|Mexico||0.0|ig-NG|false
115|Moldova||0.0||false
116|Monaco||0.0||false
117|Mongolia||0.0||false
118|Montenegro||0.0||false
119|Montserrat||0.0||false
120|Morocco||0.0||false
121|Mozambique||0.0|pt-MZ|false
122|Namibia||0.0||false
123|Nauru||0.0||false
124|Nepal||0.0||false
125|Netherlands||0.0||false
126|Netherlands Antilles||0.0||false
127|New Caledonia||0.0||false
128|Nicaragua||0.0||false
129|Niger||0.0||false
130|Nigeria||0.0|ar-LB|false
131|Niue||0.0||false
132|Norway||0.0|nb-NO|false
133|Oman||0.0||false
134|Pakistan||0.0||false
135|Palau||0.0||false
136|Panama||0.0|es-PA|false
137|Papua New Guinea||0.0|en-PG|false
138|Paraguay||0.0||false
139|Peru||0.0|es-PE|false
140|Philippines||0.0|fil-PH|false
141|Poland||0.0|pl-PL|false
142|Portugal||0.0|pt-PT|false
143|Puerto Rico||0.0|es-PR|false
144|Reunion||0.0||false
145|Romania||0.0|ro-RO|false
146|Russia||0.0||false
147|Rwanda||0.0||false
148|Samoa||0.0|en-AS|false
149|San Marino||0.0||false
150|Saudi Arabia||0.0|ar-SA|false
151|Senegal||0.0||false
152|Serbia||0.0||false
153|Seychelles||0.0||false
154|Sierra Leone||0.0||false
155|Singapore||0.0||false
156|Slovakia||0.0||false
157|Slovenia||0.0||false
158|Solomon Islands||0.0||false
159|Somalia||0.0||false
160|South Africa||0.0|en-ZA|false
161|Spain||0.0|es-ES|false
162|Sri Lanka||0.0||false
163|Sudan||0.0||false
164|Suriname||0.0|pt-BR|false
165|Svalbard||0.0||false
166|Swaziland||0.0||false
167|Sweden||0.0|sv-SE|false
168|Switzerland||0.0|de-CH|false
169|Syria||0.0||false
170|Taiwan||0.0||false
171|Tajikistan||0.0||false
172|Tanzania||0.0||false
173|Thailand||0.0|th-TH|false
174|Togo||0.0||false
175|Tokelau||0.0||false
176|Tonga||0.0||false
177|Tunisia||0.0||false
178|Turkey||0.0||false
179|Turkmenistan||0.0||false
180|Tuvalu||0.0||false
181|Uganda||0.0||false
182|Ukraine||0.0||false
183|United Arab Emirates||0.0|ar-AE|false
184|United Kingdom||0.0|en-GB|false
185|United States||0.0|en-US|false
186|Uruguay||0.0||false
187|Uzbekistan||0.0||false
188|Vanuatu||0.0||false
189|Venezuela||0.0||false
190|Vietnam||0.0|ar-YE|false
191|Virgin Islands||0.0||false
192|Yemen||0.0||false
193|Zambia||0.0||false
194|Zimbabwe||0.0|en-ZW|false
$countries$, E'\n'), E'\n') line
), added AS (
 INSERT INTO public.booking_system_setup(id,kind,name,code,rcm_id,data,active,notes)
 SELECT gen_random_uuid(),'country',c[2],'',NULL,jsonb_build_object('tax_name',c[3],'tax_rate',c[4]::numeric,'documents_culture',c[5],'system_culture',c[5],'is_default',c[6]::boolean),true,'Imported from supplied RCM Country List, row '||c[1]||'. Row numbers are not verified RCM IDs; culture settings preserved as supplied.' FROM source RETURNING *
)
INSERT INTO public.booking_system_setup_history(setup_id,before_record,after_record) SELECT id,NULL,to_jsonb(added) FROM added;