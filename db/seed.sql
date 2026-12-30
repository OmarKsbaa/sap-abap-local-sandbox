-- =====================================================================
-- SAP ABAP Offline Local Sandbox — Exact FSD Seed Data (SQLite)
-- Sources: PO Values FSD, Accounting Doc FSD, Goods Movement FSD, Mini-FSD
-- =====================================================================

CREATE TABLE IF NOT EXISTS 'ekko' (
  'mandt' NCHAR(3) NOT NULL,
  'ebeln' NCHAR(10) NOT NULL,
  'bukrs' NCHAR(4),
  'bstyp' NCHAR(1),
  'bsart' NCHAR(4),
  'bedat' NCHAR(8),
  'lifnr' NCHAR(10),
  'waers' NCHAR(5),
  'loekz' NCHAR(1),
  PRIMARY KEY ('mandt', 'ebeln')
);
CREATE TABLE IF NOT EXISTS 'ekpo' (
  'mandt' NCHAR(3) NOT NULL,
  'ebeln' NCHAR(10) NOT NULL,
  'ebelp' NCHAR(5) NOT NULL,
  'loekz' NCHAR(1),
  'retpo' NCHAR(1),
  'matnr' NCHAR(40),
  'werks' NCHAR(4),
  'menge' REAL,
  'meins' NCHAR(3),
  'netpr' REAL,
  'netwr' REAL,
  PRIMARY KEY ('mandt', 'ebeln', 'ebelp')
);
CREATE TABLE IF NOT EXISTS 'bkpf' (
  'mandt' NCHAR(3) NOT NULL,
  'bukrs' NCHAR(4) NOT NULL,
  'belnr' NCHAR(10) NOT NULL,
  'gjahr' NCHAR(4) NOT NULL,
  'blart' NCHAR(2),
  'bldat' NCHAR(8),
  'budat' NCHAR(8),
  'usnam' NCHAR(12),
  'xblnr' NCHAR(16),
  'hwaer' NCHAR(5),
  PRIMARY KEY ('mandt', 'bukrs', 'belnr', 'gjahr')
);
CREATE TABLE IF NOT EXISTS 'bseg' (
  'mandt' NCHAR(3) NOT NULL,
  'bukrs' NCHAR(4) NOT NULL,
  'belnr' NCHAR(10) NOT NULL,
  'gjahr' NCHAR(4) NOT NULL,
  'buzei' NCHAR(3) NOT NULL,
  'shkzg' NCHAR(1),
  'koart' NCHAR(1),
  'hkont' NCHAR(10),
  'lifnr' NCHAR(10),
  'ebeln' NCHAR(10),
  'ebelp' NCHAR(5),
  'matnr' NCHAR(40),
  'menge' REAL,
  'meins' NCHAR(3),
  'dmbtr' REAL,
  'wrbtr' REAL,
  'ktosl' NCHAR(3),
  PRIMARY KEY ('mandt', 'bukrs', 'belnr', 'gjahr', 'buzei')
);
CREATE TABLE IF NOT EXISTS 'mkpf' (
  'mandt' NCHAR(3) NOT NULL,
  'mblnr' NCHAR(10) NOT NULL,
  'mjahr' NCHAR(4) NOT NULL,
  'bldat' NCHAR(8),
  'budat' NCHAR(8),
  'usnam' NCHAR(12),
  PRIMARY KEY ('mandt', 'mblnr', 'mjahr')
);
CREATE TABLE IF NOT EXISTS 'mseg' (
  'mandt' NCHAR(3) NOT NULL,
  'mblnr' NCHAR(10) NOT NULL,
  'mjahr' NCHAR(4) NOT NULL,
  'zeile' NCHAR(4) NOT NULL,
  'bwart' NCHAR(3),
  'matnr' NCHAR(40),
  'werks' NCHAR(4),
  'lgort' NCHAR(4),
  'lifnr' NCHAR(10),
  'ebeln' NCHAR(10),
  'ebelp' NCHAR(5),
  'menge' REAL,
  'bstmg' REAL,
  'meins' NCHAR(3),
  'dmbtr' REAL,
  'waers' NCHAR(5),
  PRIMARY KEY ('mandt', 'mblnr', 'mjahr', 'zeile')
);
CREATE TABLE IF NOT EXISTS 'lfa1' (
  'mandt' NCHAR(3) NOT NULL,
  'lifnr' NCHAR(10) NOT NULL,
  'name1' NCHAR(35),
  PRIMARY KEY ('mandt', 'lifnr')
);
CREATE TABLE IF NOT EXISTS 'mara' (
  'mandt' NCHAR(3) NOT NULL,
  'matnr' NCHAR(40) NOT NULL,
  'mtart' NCHAR(4),
  'matkl' NCHAR(9),
  'meins' NCHAR(3),
  PRIMARY KEY ('mandt', 'matnr')
);
CREATE TABLE IF NOT EXISTS 'makt' (
  'mandt' NCHAR(3) NOT NULL,
  'matnr' NCHAR(40) NOT NULL,
  'spras' NCHAR(1) NOT NULL,
  'maktx' NCHAR(40),
  PRIMARY KEY ('mandt', 'matnr', 'spras')
);
CREATE TABLE IF NOT EXISTS 't001' (
  'mandt' NCHAR(3) NOT NULL,
  'bukrs' NCHAR(4) NOT NULL,
  'butxt' NCHAR(25),
  'waers' NCHAR(5),
  PRIMARY KEY ('mandt', 'bukrs')
);
CREATE TABLE IF NOT EXISTS 'mard' (
  'mandt' NCHAR(3) NOT NULL,
  'matnr' NCHAR(40) NOT NULL,
  'werks' NCHAR(4) NOT NULL,
  'lgort' NCHAR(4) NOT NULL,
  'labst' REAL,
  PRIMARY KEY ('mandt', 'matnr', 'werks', 'lgort')
);
CREATE TABLE IF NOT EXISTS 'ska1' (
  'mandt' NCHAR(3) NOT NULL,
  'ktopl' NCHAR(4) NOT NULL,
  'saknr' NCHAR(10) NOT NULL,
  'txt50' NCHAR(50),
  PRIMARY KEY ('mandt', 'ktopl', 'saknr')
);
CREATE TABLE IF NOT EXISTS 'zomar_mat_chg' (
  'mandt' NCHAR(3) NOT NULL,
  'matnr' NCHAR(40) NOT NULL,
  'maktx' NCHAR(40),
  'new_price' REAL,
  'qty' REAL,
  'total_val' REAL,
  'remark' NCHAR(60),
  'ernam' NCHAR(12),
  'erdat' NCHAR(8),
  PRIMARY KEY ('mandt', 'matnr')
);
CREATE TABLE IF NOT EXISTS 'zist_comments' (
  'mandt' NCHAR(3) NOT NULL,
  'doc_key' NCHAR(30) NOT NULL,
  'comments' NCHAR(100),
  'updated_by' NCHAR(12),
  'updated_on' NCHAR(8),
  PRIMARY KEY ('mandt', 'doc_key')
);

-- Delete existing rows before seeding (idempotent)
DELETE FROM 'ekko';
DELETE FROM 'ekpo';
DELETE FROM 'bkpf';
DELETE FROM 'bseg';
DELETE FROM 'mkpf';
DELETE FROM 'mseg';
DELETE FROM 'lfa1';
DELETE FROM 'mara';
DELETE FROM 'makt';
DELETE FROM 't001';
DELETE FROM 'mard';
DELETE FROM 'ska1';

-- EKKO (21 rows)
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000000','3310','F','NB','20261129','33300001','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000001','3310','F','NB','20261130','33300001','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000003','3310','F','NB','20261130','33300001','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000004','3310','F','NB','20261130','33300001','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000005','3310','F','NB','20261201','33300082','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000006','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000007','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000008','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000009','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000010','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000011','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000012','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000013','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000014','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000015','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000016','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000017','3310','F','NB','20261201','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000018','3310','F','NB','20261203','EWM33-SU01','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000019','3310','F','NB','20261207','33300001','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4500000020','3310','F','NB','20261130','33300001','AED','');
INSERT INTO 'ekko' ('mandt','ebeln','bukrs','bstyp','bsart','bedat','lifnr','waers','loekz') VALUES ('100','4600000000','3310','K','MK','20240428','33300001','AED','');

-- EKPO (25 rows)
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000001','00010','','','1','3310',1,'PC',200,200);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000001','00020','','','1','3310',2,'PC',1200,2400);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000001','00030','','','1','3310',1,'PC',5000,5000);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000003','00010','','','1','3310',2,'PC',5000,10000);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000004','00010','','','1','3310',2,'PC',1200,2400);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000005','00010','','','1','3310',10,'PC',100,1000);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000006','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000006','00020','','','1','3310',2,'PC',200,400);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000006','00030','','','1','3310',2,'PC',1500,3000);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000007','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000007','00020','','','SG-CFP-ADAPTER','3310',12,'EA',10,120);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000008','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000009','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000010','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000011','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000012','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000013','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000014','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000015','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000016','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000017','00010','','','SG-CFP-ADAPTER','3310',10,'EA',10,100);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000018','00010','','','SG-CFP-ADAPTER','3310',20,'EA',10,200);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000019','00010','','','SG-CFP-ADAPTER','3310',12,'EA',200,2400);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4500000020','00010','','','1','3310',2,'PC',1200,2400);
INSERT INTO 'ekpo' ('mandt','ebeln','ebelp','loekz','retpo','matnr','werks','menge','meins','netpr','netwr') VALUES ('100','4600000000','00010','','','1','3310',0,'PC',0,0);

-- BKPF (15 rows)
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','4900000000','2022','WA','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000000','2022','WE','20261201','20220505','MUHAMEDABAP','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000001','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000002','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000003','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000004','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000005','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000006','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000007','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000008','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000009','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000010','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000011','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5000000012','2022','WE','20220401','20220401','IBRAHIM','','AED');
INSERT INTO 'bkpf' ('mandt','bukrs','belnr','gjahr','blart','bldat','budat','usnam','xblnr','hwaer') VALUES ('100','3310','5100000000','2022','RE','20220505','20220505','MUHAMEDABAP','1254','AED');

-- BSEG (28 rows)
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000000','2022','001','S','M','13600000','33300082','4500000005','00010','1',10,'PC',1000,1000,'BSX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000000','2022','002','H','S','21120000','33300082','4500000005','00010','1',10,'PC',1000,1000,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000001','2022','001','H','S','21120000','EWM33-SU01','4500000006','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000001','2022','002','S','S','52041000','EWM33-SU01','4500000006','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000002','2022','001','H','S','21120000','EWM33-SU01','4500000007','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000002','2022','002','S','S','52041000','EWM33-SU01','4500000007','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000003','2022','001','H','S','21120000','EWM33-SU01','4500000008','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000003','2022','002','S','S','52041000','EWM33-SU01','4500000008','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000004','2022','001','H','S','21120000','EWM33-SU01','4500000009','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000004','2022','002','S','S','52041000','EWM33-SU01','4500000009','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000005','2022','001','H','S','21120000','EWM33-SU01','4500000010','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000005','2022','002','S','S','52041000','EWM33-SU01','4500000010','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000006','2022','001','H','S','21120000','EWM33-SU01','4500000011','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000006','2022','002','S','S','52041000','EWM33-SU01','4500000011','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000007','2022','001','H','S','21120000','EWM33-SU01','4500000012','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000007','2022','002','S','S','52041000','EWM33-SU01','4500000012','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000008','2022','001','H','S','21120000','EWM33-SU01','4500000013','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000008','2022','002','S','S','52041000','EWM33-SU01','4500000013','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000009','2022','001','H','S','21120000','EWM33-SU01','4500000014','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000009','2022','002','S','S','52041000','EWM33-SU01','4500000014','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000010','2022','001','H','S','21120000','EWM33-SU01','4500000015','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000010','2022','002','S','S','52041000','EWM33-SU01','4500000015','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000011','2022','001','H','S','21120000','EWM33-SU01','4500000016','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000011','2022','002','S','S','52041000','EWM33-SU01','4500000016','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000012','2022','001','H','S','21120000','EWM33-SU01','4500000017','00010','SG-CFP-ADAPTER',10,'EA',100,100,'WRX');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5000000012','2022','002','S','S','52041000','EWM33-SU01','4500000017','00010','SG-CFP-ADAPTER',10,'EA',100,100,'PRD');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5100000000','2022','001','H','K','21100000','33300082','','','',0,'',1000,1000,'KBS');
INSERT INTO 'bseg' ('mandt','bukrs','belnr','gjahr','buzei','shkzg','koart','hkont','lifnr','ebeln','ebelp','matnr','menge','meins','dmbtr','wrbtr','ktosl') VALUES ('100','3310','5100000000','2022','002','S','S','21120000','','4500000005','00010','1',10,'PC',1000,1000,'WRX');

-- MKPF (14 rows)
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','4900000000','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000000','2022','20261201','20220505','MUHAMEDABAP');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000001','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000002','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000003','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000004','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000005','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000006','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000007','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000008','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000009','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000010','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000011','2022','20220401','20220401','IBRAHIM');
INSERT INTO 'mkpf' ('mandt','mblnr','mjahr','bldat','budat','usnam') VALUES ('100','5000000012','2022','20220401','20220401','IBRAHIM');

-- MSEG (14 rows)
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','4900000000','2022','0001','561','SG-CFP-ADAPTER','3310','331A','','','',100,100,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000000','2022','0001','101','1','3310','331A','33300082','4500000005','00010',10,10,'PC',1000,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000001','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000006','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000002','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000007','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000003','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000008','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000004','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000009','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000005','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000010','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000006','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000011','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000007','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000012','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000008','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000013','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000009','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000014','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000010','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000015','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000011','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000016','00010',10,10,'EA',0,'AED');
INSERT INTO 'mseg' ('mandt','mblnr','mjahr','zeile','bwart','matnr','werks','lgort','lifnr','ebeln','ebelp','menge','bstmg','meins','dmbtr','waers') VALUES ('100','5000000012','2022','0001','101','SG-CFP-ADAPTER','3310','331A','EWM33-SU01','4500000017','00010',10,10,'EA',0,'AED');

-- LFA1 (3 rows)
INSERT INTO 'lfa1' ('mandt','lifnr','name1') VALUES ('100','33300001','Preferred Vendor 01');
INSERT INTO 'lfa1' ('mandt','lifnr','name1') VALUES ('100','33300082','Domestic AE Supplier (Ariba Sourcin');
INSERT INTO 'lfa1' ('mandt','lifnr','name1') VALUES ('100','EWM33-SU01','EWM Supplier 01');

-- MARA (2 rows)
INSERT INTO 'mara' ('mandt','matnr','mtart','matkl','meins') VALUES ('100','1','HAWA','L001','PC');
INSERT INTO 'mara' ('mandt','matnr','mtart','matkl','meins') VALUES ('100','SG-CFP-ADAPTER','HALB','01','EA');

-- MAKT (2 rows)
INSERT INTO 'makt' ('mandt','matnr','spras','maktx') VALUES ('100','1','E','test ptp');
INSERT INTO 'makt' ('mandt','matnr','spras','maktx') VALUES ('100','SG-CFP-ADAPTER','E','Adapter');

-- T001 (1 row)
INSERT INTO 't001' ('mandt','bukrs','butxt','waers') VALUES ('100','3310','iStart Training Company','AED');

-- MARD (2 rows)
INSERT INTO 'mard' ('mandt','matnr','werks','lgort','labst') VALUES ('100','1','3310','331A',10);
INSERT INTO 'mard' ('mandt','matnr','werks','lgort','labst') VALUES ('100','SG-CFP-ADAPTER','3310','331A',220);

-- SKA1 (4 rows)
INSERT INTO 'ska1' ('mandt','ktopl','saknr','txt50') VALUES ('100','INT','13600000','Inventory - Finished Goods');
INSERT INTO 'ska1' ('mandt','ktopl','saknr','txt50') VALUES ('100','INT','21100000','Trade Payables Domestic');
INSERT INTO 'ska1' ('mandt','ktopl','saknr','txt50') VALUES ('100','INT','21120000','GR/IR Clearing Account');
INSERT INTO 'ska1' ('mandt','ktopl','saknr','txt50') VALUES ('100','INT','52041000','Price Differences');

-- =====================================================================
-- Phase 2 Flight Model Tables (SCARR & SPFLI) for ZSTD_DEBUG_FS & ST05
-- =====================================================================
CREATE TABLE IF NOT EXISTS 'scarr' (
  'mandt' NCHAR(3) NOT NULL,
  'carrid' NCHAR(3) NOT NULL,
  'carrname' NCHAR(20),
  'currcode' NCHAR(5),
  'url' NCHAR(255),
  PRIMARY KEY ('mandt', 'carrid')
);
CREATE TABLE IF NOT EXISTS 'spfli' (
  'mandt' NCHAR(3) NOT NULL,
  'carrid' NCHAR(3) NOT NULL,
  'connid' NCHAR(4) NOT NULL,
  'countryfr' NCHAR(3),
  'cityfrom' NCHAR(20),
  'airpfrom' NCHAR(3),
  'countryto' NCHAR(3),
  'cityto' NCHAR(20),
  'airpto' NCHAR(3),
  'fltime' INTEGER,
  'distance' INTEGER,
  PRIMARY KEY ('mandt', 'carrid', 'connid')
);

DELETE FROM 'scarr';
DELETE FROM 'spfli';

-- SCARR (5 airlines)
INSERT INTO 'scarr' ('mandt','carrid','carrname','currcode','url') VALUES ('100','LH','Lufthansa','EUR','https://www.lufthansa.com');
INSERT INTO 'scarr' ('mandt','carrid','carrname','currcode','url') VALUES ('100','AA','American Airlines','USD','https://www.aa.com');
INSERT INTO 'scarr' ('mandt','carrid','carrname','currcode','url') VALUES ('100','SQ','Singapore Airlines','SGD','https://www.singaporeair.com');
INSERT INTO 'scarr' ('mandt','carrid','carrname','currcode','url') VALUES ('100','EK','Emirates','AED','https://www.emirates.com');
INSERT INTO 'scarr' ('mandt','carrid','carrname','currcode','url') VALUES ('100','MS','EgyptAir','EGP','https://www.egyptair.com');

-- SPFLI (7 flight connections)
INSERT INTO 'spfli' ('mandt','carrid','connid','countryfr','cityfrom','airpfrom','countryto','cityto','airpto','fltime','distance') VALUES ('100','LH','0400','DE','FRANKFURT','FRA','US','NEW YORK','JFK',510,6162);
INSERT INTO 'spfli' ('mandt','carrid','connid','countryfr','cityfrom','airpfrom','countryto','cityto','airpto','fltime','distance') VALUES ('100','LH','0402','DE','FRANKFURT','FRA','AE','DUBAI','DXB',390,4845);
INSERT INTO 'spfli' ('mandt','carrid','connid','countryfr','cityfrom','airpfrom','countryto','cityto','airpto','fltime','distance') VALUES ('100','AA','0017','US','NEW YORK','JFK','US','SAN FRANCISCO','SFO',361,4150);
INSERT INTO 'spfli' ('mandt','carrid','connid','countryfr','cityfrom','airpfrom','countryto','cityto','airpto','fltime','distance') VALUES ('100','SQ','0002','SG','SINGAPORE','SIN','US','SAN FRANCISCO','SFO',920,13593);
INSERT INTO 'spfli' ('mandt','carrid','connid','countryfr','cityfrom','airpfrom','countryto','cityto','airpto','fltime','distance') VALUES ('100','EK','0201','AE','DUBAI','DXB','US','NEW YORK','JFK',840,11023);
INSERT INTO 'spfli' ('mandt','carrid','connid','countryfr','cityfrom','airpfrom','countryto','cityto','airpto','fltime','distance') VALUES ('100','EK','0927','AE','DUBAI','DXB','EG','CAIRO','CAI',245,2415);
INSERT INTO 'spfli' ('mandt','carrid','connid','countryfr','cityfrom','airpfrom','countryto','cityto','airpto','fltime','distance') VALUES ('100','MS','0911','EG','CAIRO','CAI','AE','DUBAI','DXB',215,2415);
